package com.bantler.service;

import com.bantler.api.error.BantlerException;
import com.bantler.core.accounting.PortfolioAccounting;
import com.bantler.core.accounting.PositionState;
import com.bantler.core.model.*;
import com.bantler.domain.entity.*;
import com.bantler.domain.repository.*;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;

@Service
public class OrderService {

    private final MatchingEngineRegistry engineRegistry;
    private final InstrumentRepository instrumentRepository;
    private final AccountRepository accountRepository;
    private final OrderRepository orderRepository;
    private final OrderEventRepository orderEventRepository;
    private final TradeRepository tradeRepository;
    private final PositionRepository positionRepository;
    private final AccountLedgerEntryRepository ledgerRepository;
    private final PortfolioSnapshotRepository snapshotRepository;
    private final OrderRejectionAuditService rejectionAuditService;
    private final AuditService auditService;
    private final ApplicationEventPublisher eventPublisher;

    public OrderService(
            MatchingEngineRegistry engineRegistry,
            InstrumentRepository instrumentRepository,
            AccountRepository accountRepository,
            OrderRepository orderRepository,
            OrderEventRepository orderEventRepository,
            TradeRepository tradeRepository,
            PositionRepository positionRepository,
            AccountLedgerEntryRepository ledgerRepository,
            PortfolioSnapshotRepository snapshotRepository,
            OrderRejectionAuditService rejectionAuditService,
            AuditService auditService,
            ApplicationEventPublisher eventPublisher
    ) {
        this.engineRegistry = engineRegistry;
        this.instrumentRepository = instrumentRepository;
        this.accountRepository = accountRepository;
        this.orderRepository = orderRepository;
        this.orderEventRepository = orderEventRepository;
        this.tradeRepository = tradeRepository;
        this.positionRepository = positionRepository;
        this.ledgerRepository = ledgerRepository;
        this.snapshotRepository = snapshotRepository;
        this.rejectionAuditService = rejectionAuditService;
        this.auditService = auditService;
        this.eventPublisher = eventPublisher;
    }

    public record SubmitOrderCommand(
            UUID userId,
            String clientOrderId,
            String symbol,
            OrderSide side,
            OrderType type,
            BigDecimal quantity,
            BigDecimal limitPrice,
            String clientIp
    ) {}

    public record OrderDetailResult(
            OrderEntity order,
            List<OrderEventEntity> events
    ) {}

    @Transactional
    public OrderDetailResult submitOrder(SubmitOrderCommand cmd) {
        AccountEntity userAccount = accountRepository.findByUserId(cmd.userId())
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND",
                        "Trading account not found."));
        return submitOrderForAccount(userAccount.getId(), cmd.userId(), cmd.clientOrderId(), cmd.symbol(),
                cmd.side(), cmd.type(), cmd.quantity(), cmd.limitPrice(), cmd.clientIp(), true);
    }

    @Transactional
    public OrderDetailResult submitOrderForAccount(
            UUID accountId,
            UUID actorUserId,
            String rawClientOrderId,
            String rawSymbol,
            OrderSide side,
            OrderType type,
            BigDecimal quantity,
            BigDecimal limitPrice,
            String clientIp,
            boolean recordAuditAndSnapshot
    ) {
        String symbol = rawSymbol.trim().toUpperCase(Locale.ROOT);
        String clientOrderId = rawClientOrderId.trim();

        if (orderRepository.findByAccountIdAndClientOrderId(accountId, clientOrderId).isPresent()) {
            throw new BantlerException(HttpStatus.CONFLICT, "DUPLICATE_CLIENT_ORDER_ID",
                    "An order with clientOrderId '" + clientOrderId + "' already exists on this account.");
        }

        InstrumentEntity instrument = instrumentRepository.findBySymbolForUpdate(symbol)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "UNKNOWN_INSTRUMENT",
                        "Unsupported instrument symbol: " + symbol));

        AccountEntity takerAccount = accountRepository.findByIdForUpdate(accountId)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND",
                        "Trading account not found."));

        InstrumentSpec spec = instrument.toSpec();
        long seq = engineRegistry.nextSequence();
        Instant now = Instant.now();

        if (!spec.active()) {
            rejectAndThrow(takerAccount.getId(), clientOrderId, symbol, side, type, quantity, limitPrice,
                    instrument.getLastPrice(), seq, "INSTRUMENT_INACTIVE",
                    "Instrument " + symbol + " is currently halted or inactive.", recordAuditAndSnapshot);
        }
        if (!spec.isValidQuantity(quantity)) {
            rejectAndThrow(takerAccount.getId(), clientOrderId, symbol, side, type, quantity, limitPrice,
                    instrument.getLastPrice(), seq, "INVALID_QUANTITY",
                    "Quantity must be positive and a multiple of lotSize " + spec.lotSize(), recordAuditAndSnapshot);
        }
        if (type == OrderType.LIMIT && !spec.isValidPrice(limitPrice)) {
            rejectAndThrow(takerAccount.getId(), clientOrderId, symbol, side, type, quantity, limitPrice,
                    instrument.getLastPrice(), seq, "INVALID_PRICE",
                    "Limit price must be positive and a multiple of tickSize " + spec.tickSize(), recordAuditAndSnapshot);
        }
        if (type == OrderType.MARKET && limitPrice != null) {
            rejectAndThrow(takerAccount.getId(), clientOrderId, symbol, side, type, quantity, limitPrice,
                    instrument.getLastPrice(), seq, "INVALID_MARKET_PRICE",
                    "Market orders must not specify a limit price.", recordAuditAndSnapshot);
        }

        BigDecimal normalizedQty = quantity.setScale(spec.quantityScale(), RoundingMode.UNNECESSARY);
        BigDecimal normalizedLimitPrice = limitPrice != null
                ? limitPrice.setScale(spec.priceScale(), RoundingMode.UNNECESSARY)
                : null;

        BigDecimal initialReserve = BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
        PositionEntity takerPosition = null;

        if (side == OrderSide.BUY) {
            if (type == OrderType.LIMIT) {
                initialReserve = normalizedLimitPrice.multiply(normalizedQty).setScale(4, RoundingMode.HALF_UP);
                if (takerAccount.getAvailableCash().compareTo(initialReserve) < 0) {
                    rejectAndThrow(takerAccount.getId(), clientOrderId, symbol, side, type, normalizedQty, normalizedLimitPrice,
                            instrument.getLastPrice(), seq, "INSUFFICIENT_FUNDS",
                            "Insufficient available simulated cash (" + takerAccount.getAvailableCash() + " available, "
                                    + initialReserve + " required).", recordAuditAndSnapshot);
                }
                takerAccount.setReservedCash(takerAccount.getReservedCash().add(initialReserve));
                takerAccount.setUpdatedAt(now);
                accountRepository.save(takerAccount);
                appendLedger(takerAccount, "ORDER_RESERVE", BigDecimal.ZERO, initialReserve, clientOrderId,
                        "Reserved cash for BUY LIMIT " + normalizedQty + " " + symbol + " @ " + normalizedLimitPrice, now);
            } else {
                BigDecimal estimatedCost = engineRegistry.getEngine()
                        .estimateMarketBuyNotional(symbol, normalizedQty, takerAccount.getId())
                        .setScale(4, RoundingMode.HALF_UP);
                if (estimatedCost.compareTo(BigDecimal.ZERO) > 0
                        && takerAccount.getAvailableCash().compareTo(estimatedCost) < 0) {
                    rejectAndThrow(takerAccount.getId(), clientOrderId, symbol, side, type, normalizedQty, null,
                            instrument.getLastPrice(), seq, "INSUFFICIENT_FUNDS",
                            "Insufficient available simulated cash for market buy (" + takerAccount.getAvailableCash()
                                    + " available, " + estimatedCost + " estimated required).", recordAuditAndSnapshot);
                }
            }
        } else {
            takerPosition = positionRepository.findByAccountIdAndSymbolForUpdate(takerAccount.getId(), symbol)
                    .orElse(null);
            BigDecimal availableQty = takerPosition != null ? takerPosition.getAvailableQuantity() : BigDecimal.ZERO;
            if (availableQty.compareTo(normalizedQty) < 0) {
                rejectAndThrow(takerAccount.getId(), clientOrderId, symbol, side, type, normalizedQty, normalizedLimitPrice,
                        instrument.getLastPrice(), seq, "INSUFFICIENT_POSITION",
                        "Insufficient available " + symbol + " quantity (" + availableQty + " available, "
                                + normalizedQty + " requested).", recordAuditAndSnapshot);
            }
            takerPosition.setReservedQuantity(takerPosition.getReservedQuantity().add(normalizedQty));
            takerPosition.setUpdatedAt(now);
            positionRepository.save(takerPosition);
        }

        // Ensure in-memory order book stays synchronized with DB if transaction rolls back
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status != STATUS_COMMITTED) {
                        engineRegistry.reloadSymbolBook(symbol);
                    }
                }
            });
        }

        UUID orderId = UUID.randomUUID();
        OrderRequest request = new OrderRequest(
                orderId,
                clientOrderId,
                takerAccount.getId(),
                symbol,
                side,
                type,
                normalizedQty,
                normalizedLimitPrice,
                now,
                seq
        );

        MatchResult matchResult = engineRegistry.getEngine().submit(request);
        if (!matchResult.accepted()) {
            rejectAndThrow(takerAccount.getId(), clientOrderId, symbol, side, type, normalizedQty, normalizedLimitPrice,
                    instrument.getLastPrice(), seq, matchResult.rejectionCode(), matchResult.rejectionReason(),
                    recordAuditAndSnapshot);
        }

        // Persist taker order
        OrderEntity takerOrder = new OrderEntity();
        takerOrder.setId(orderId);
        takerOrder.setAccountId(takerAccount.getId());
        takerOrder.setClientOrderId(clientOrderId);
        takerOrder.setSymbol(symbol);
        takerOrder.setSide(side);
        takerOrder.setOrderType(type);
        takerOrder.setStatus(matchResult.finalStatus());
        takerOrder.setQuantity(normalizedQty);
        takerOrder.setFilledQuantity(matchResult.filledQuantity());
        takerOrder.setRemainingQuantity(matchResult.remainingQuantity());
        takerOrder.setLimitPrice(normalizedLimitPrice);
        takerOrder.setAverageFillPrice(matchResult.averageExecutionPrice());
        takerOrder.setReferencePriceAtSubmit(instrument.getLastPrice());
        takerOrder.setSequenceNumber(seq);
        takerOrder.setCreatedAt(now);
        takerOrder.setUpdatedAt(now);

        if (side == OrderSide.BUY && type == OrderType.LIMIT && matchResult.finalStatus().isActiveOnBook()) {
            takerOrder.setReservedAmount(normalizedLimitPrice.multiply(matchResult.remainingQuantity())
                    .setScale(4, RoundingMode.HALF_UP));
        } else {
            takerOrder.setReservedAmount(BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP));
        }
        orderRepository.save(takerOrder);

        // If SELL MARKET had unfilled remainder cancelled, release that unexecuted reserved quantity
        if (side == OrderSide.SELL && type == OrderType.MARKET
                && matchResult.filledQuantity().compareTo(normalizedQty) < 0) {
            BigDecimal unfilledQty = normalizedQty.subtract(matchResult.filledQuantity());
            takerPosition.setReservedQuantity(takerPosition.getReservedQuantity().subtract(unfilledQty));
            takerPosition.setUpdatedAt(now);
            positionRepository.save(takerPosition);
        }

        // Update touched maker orders in DB
        Map<UUID, OrderEntity> makerOrdersById = new HashMap<>();
        for (RestingOrder maker : matchResult.touchedMakerOrders()) {
            OrderEntity makerEntity = orderRepository.findById(maker.getOrderId())
                    .orElseThrow(() -> new IllegalStateException("Maker order missing in DB: " + maker.getOrderId()));
            makerEntity.setFilledQuantity(maker.getFilledQuantity());
            makerEntity.setRemainingQuantity(maker.getRemainingQuantity());
            makerEntity.setStatus(maker.getRemainingQuantity().compareTo(BigDecimal.ZERO) == 0
                    ? OrderStatus.FILLED
                    : OrderStatus.PARTIALLY_FILLED);
            if (makerEntity.getSide() == OrderSide.BUY) {
                makerEntity.setReservedAmount(makerEntity.getLimitPrice()
                        .multiply(maker.getRemainingQuantity())
                        .setScale(4, RoundingMode.HALF_UP));
            }
            makerEntity.setUpdatedAt(now);
            orderRepository.save(makerEntity);
            makerOrdersById.put(makerEntity.getId(), makerEntity);
        }

        // Persist order events
        List<OrderEventEntity> takerEvents = new ArrayList<>();
        for (OrderEventRecord rec : matchResult.events()) {
            OrderEventEntity ev = new OrderEventEntity();
            ev.setId(rec.eventId());
            ev.setOrderId(rec.orderId());
            ev.setEventType(rec.eventType());
            ev.setPreviousStatus(rec.previousStatus() != null ? rec.previousStatus().name() : null);
            ev.setNewStatus(rec.newStatus().name());
            ev.setFilledQuantity(rec.filledQuantity());
            ev.setRemainingQuantity(rec.remainingQuantity());
            ev.setPrice(rec.price());
            ev.setReason(rec.reason());
            ev.setOccurredAt(rec.occurredAt());
            orderEventRepository.save(ev);
            if (rec.orderId().equals(orderId)) {
                takerEvents.add(ev);
            }
        }

        // Settle each trade execution for both taker and maker
        BigDecimal latestExecPrice = null;
        BigDecimal totalTradeVolume = BigDecimal.ZERO;
        for (TradeExecution exec : matchResult.executions()) {
            TradeEntity trade = new TradeEntity();
            trade.setId(exec.tradeId());
            trade.setSymbol(exec.symbol());
            trade.setBuyOrderId(exec.buyOrderId());
            trade.setSellOrderId(exec.sellOrderId());
            trade.setBuyerAccountId(exec.buyerAccountId());
            trade.setSellerAccountId(exec.sellerAccountId());
            trade.setMakerOrderId(exec.makerOrderId());
            trade.setTakerOrderId(exec.takerOrderId());
            trade.setTakerSide(exec.takerSide());
            trade.setExecutionPrice(exec.executionPrice());
            trade.setQuantity(exec.quantity());
            trade.setNotional(exec.notional().setScale(4, RoundingMode.HALF_UP));
            trade.setExecutedAt(exec.executedAt());
            tradeRepository.save(trade);

            settleTakerFill(takerAccount, takerOrder, exec, now);
            OrderEntity makerOrder = makerOrdersById.get(exec.makerOrderId());
            settleMakerFill(makerOrder, exec, now);

            latestExecPrice = exec.executionPrice();
            totalTradeVolume = totalTradeVolume.add(exec.quantity());
        }

        // Update instrument stats if trades occurred
        if (latestExecPrice != null) {
            instrument.setLastPrice(latestExecPrice);
            if (latestExecPrice.compareTo(instrument.getHighPrice()) > 0) {
                instrument.setHighPrice(latestExecPrice);
            }
            if (latestExecPrice.compareTo(instrument.getLowPrice()) < 0) {
                instrument.setLowPrice(latestExecPrice);
            }
            instrument.setVolume24h(instrument.getVolume24h().add(totalTradeVolume));
            instrument.setUpdatedAt(now);
            instrumentRepository.save(instrument);
        }

        if (recordAuditAndSnapshot && actorUserId != null) {
            auditService.record(actorUserId, "ORDER_SUBMITTED", "ORDER", orderId.toString(), clientIp,
                    side + " " + type + " " + normalizedQty + " " + symbol
                            + (normalizedLimitPrice != null ? " @ " + normalizedLimitPrice : "")
                            + " -> " + matchResult.finalStatus());
            if (!matchResult.executions().isEmpty()) {
                capturePortfolioSnapshot(takerAccount.getId(), now);
            }
            publishAfterCommit("ORDER", symbol, now);
        }

        return new OrderDetailResult(takerOrder, takerEvents);
    }

    @Transactional
    public OrderDetailResult cancelOrder(UUID userId, UUID orderId, String clientIp) {
        AccountEntity account = accountRepository.findByUserIdForUpdate(userId)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND",
                        "Trading account not found."));

        OrderEntity order = orderRepository.findByIdAndAccountIdForUpdate(orderId, account.getId())
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND",
                        "Order not found for this account."));

        if (!order.getStatus().isActiveOnBook()) {
            throw new BantlerException(HttpStatus.CONFLICT, "ORDER_NOT_CANCELLABLE",
                    "Order in status " + order.getStatus() + " cannot be cancelled.");
        }

        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status != STATUS_COMMITTED) {
                        engineRegistry.reloadSymbolBook(order.getSymbol());
                    }
                }
            });
        }

        Instant now = Instant.now();
        OrderEventRecord cancelRecord = engineRegistry.getEngine()
                .cancel(order.getSymbol(), order.getId(), account.getId(), now)
                .orElseThrow(() -> new BantlerException(HttpStatus.CONFLICT, "ORDER_NOT_CANCELLABLE",
                        "Order is no longer active on the matching book."));

        BigDecimal remainingQty = order.getRemainingQuantity();
        if (order.getSide() == OrderSide.BUY && order.getReservedAmount().compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal toRelease = order.getReservedAmount();
            account.setReservedCash(account.getReservedCash().subtract(toRelease));
            account.setUpdatedAt(now);
            accountRepository.save(account);
            appendLedger(account, "ORDER_RELEASE", BigDecimal.ZERO, toRelease.negate(), order.getId().toString(),
                    "Released reserved cash upon cancellation of order " + order.getClientOrderId(), now);
        } else if (order.getSide() == OrderSide.SELL && remainingQty.compareTo(BigDecimal.ZERO) > 0) {
            PositionEntity pos = positionRepository.findByAccountIdAndSymbolForUpdate(account.getId(), order.getSymbol())
                    .orElseThrow(() -> new IllegalStateException("Position missing during sell order cancel"));
            pos.setReservedQuantity(pos.getReservedQuantity().subtract(remainingQty));
            pos.setUpdatedAt(now);
            positionRepository.save(pos);
        }

        order.setStatus(OrderStatus.CANCELLED);
        order.setRemainingQuantity(BigDecimal.ZERO);
        order.setReservedAmount(BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP));
        order.setUpdatedAt(now);
        orderRepository.save(order);

        OrderEventEntity event = new OrderEventEntity();
        event.setId(cancelRecord.eventId());
        event.setOrderId(order.getId());
        event.setEventType("CANCELLED");
        event.setPreviousStatus(cancelRecord.previousStatus() != null ? cancelRecord.previousStatus().name() : null);
        event.setNewStatus(OrderStatus.CANCELLED.name());
        event.setFilledQuantity(order.getFilledQuantity());
        event.setRemainingQuantity(remainingQty);
        event.setPrice(order.getLimitPrice());
        event.setReason("Cancelled by user");
        event.setOccurredAt(now);
        orderEventRepository.save(event);

        auditService.record(userId, "ORDER_CANCELLED", "ORDER", order.getId().toString(), clientIp,
                "Cancelled remaining quantity " + remainingQty + " on " + order.getSymbol());

        publishAfterCommit("CANCEL", order.getSymbol(), now);

        return new OrderDetailResult(order, orderEventRepository.findByOrderIdOrderByOccurredAtAsc(order.getId()));
    }

    private void publishAfterCommit(String reason, String symbol, Instant occurredAt) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    eventPublisher.publishEvent(new MarketActivityEvent(reason, symbol, occurredAt));
                }
            });
        } else {
            eventPublisher.publishEvent(new MarketActivityEvent(reason, symbol, occurredAt));
        }
    }

    @Transactional(readOnly = true)
    public Page<OrderEntity> listAccountOrders(
            UUID userId,
            String symbol,
            OrderStatus status,
            Instant fromTime,
            Instant toTime,
            Pageable pageable
    ) {
        AccountEntity account = accountRepository.findByUserId(userId)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND", "Account not found."));
        String symFilter = (symbol == null || symbol.isBlank()) ? null : symbol.trim().toUpperCase(Locale.ROOT);
        Specification<OrderEntity> spec = (root, query, cb) -> {
            List<jakarta.persistence.criteria.Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("accountId"), account.getId()));
            if (symFilter != null) {
                predicates.add(cb.equal(cb.upper(root.get("symbol")), symFilter));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (fromTime != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), fromTime));
            }
            if (toTime != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), toTime));
            }
            return cb.and(predicates.toArray(jakarta.persistence.criteria.Predicate[]::new));
        };
        Pageable sorted = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                Sort.by(Sort.Direction.DESC, "createdAt"));
        return orderRepository.findAll(spec, sorted);
    }

    @Transactional(readOnly = true)
    public OrderDetailResult getAccountOrder(UUID userId, UUID orderId) {
        AccountEntity account = accountRepository.findByUserId(userId)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND", "Account not found."));
        OrderEntity order = orderRepository.findByIdAndAccountId(orderId, account.getId())
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Order not found."));
        return new OrderDetailResult(order, orderEventRepository.findByOrderIdOrderByOccurredAtAsc(order.getId()));
    }

    @Transactional(readOnly = true)
    public Page<TradeEntity> listAccountTrades(
            UUID userId,
            String symbol,
            Instant fromTime,
            Instant toTime,
            Pageable pageable
    ) {
        AccountEntity account = accountRepository.findByUserId(userId)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND", "Account not found."));
        String symFilter = (symbol == null || symbol.isBlank()) ? null : symbol.trim().toUpperCase(Locale.ROOT);
        Specification<TradeEntity> spec = (root, query, cb) -> {
            List<jakarta.persistence.criteria.Predicate> predicates = new ArrayList<>();
            predicates.add(cb.or(
                    cb.equal(root.get("buyerAccountId"), account.getId()),
                    cb.equal(root.get("sellerAccountId"), account.getId())
            ));
            if (symFilter != null) {
                predicates.add(cb.equal(cb.upper(root.get("symbol")), symFilter));
            }
            if (fromTime != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("executedAt"), fromTime));
            }
            if (toTime != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("executedAt"), toTime));
            }
            return cb.and(predicates.toArray(jakarta.persistence.criteria.Predicate[]::new));
        };
        Pageable sorted = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(),
                Sort.by(Sort.Direction.DESC, "executedAt"));
        return tradeRepository.findAll(spec, sorted);
    }

    private void settleTakerFill(AccountEntity takerAccount, OrderEntity takerOrder, TradeExecution exec, Instant now) {
        BigDecimal execNotional = exec.notional().setScale(4, RoundingMode.HALF_UP);
        if (takerOrder.getSide() == OrderSide.BUY) {
            BigDecimal released = takerOrder.getOrderType() == OrderType.LIMIT
                    ? takerOrder.getLimitPrice().multiply(exec.quantity()).setScale(4, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
            takerAccount.setReservedCash(takerAccount.getReservedCash().subtract(released));
            takerAccount.setCashBalance(takerAccount.getCashBalance().subtract(execNotional));
            takerAccount.setUpdatedAt(now);
            accountRepository.save(takerAccount);
            appendLedger(takerAccount, "TRADE_DEBIT", execNotional.negate(), released.negate(), exec.tradeId().toString(),
                    "Bought " + exec.quantity() + " " + exec.symbol() + " @ " + exec.executionPrice(), now);

            PositionEntity pos = getOrCreatePositionForUpdate(takerAccount.getId(), exec.symbol(), now);
            PositionState updated = PortfolioAccounting.applyBuyFill(pos.toState(), exec.quantity(), exec.executionPrice());
            pos.applyState(updated, now);
            positionRepository.save(pos);
        } else {
            PositionEntity pos = positionRepository.findByAccountIdAndSymbolForUpdate(takerAccount.getId(), exec.symbol())
                    .orElseThrow(() -> new IllegalStateException("Taker sell position missing"));
            PositionState updated = PortfolioAccounting.applySellFill(pos.toState(), exec.quantity(), exec.executionPrice(), true);
            pos.applyState(updated, now);
            positionRepository.save(pos);

            takerAccount.setCashBalance(takerAccount.getCashBalance().add(execNotional));
            takerAccount.setUpdatedAt(now);
            accountRepository.save(takerAccount);
            appendLedger(takerAccount, "TRADE_CREDIT", execNotional, BigDecimal.ZERO, exec.tradeId().toString(),
                    "Sold " + exec.quantity() + " " + exec.symbol() + " @ " + exec.executionPrice(), now);
        }
    }

    private void settleMakerFill(OrderEntity makerOrder, TradeExecution exec, Instant now) {
        AccountEntity makerAccount = accountRepository.findByIdForUpdate(makerOrder.getAccountId())
                .orElseThrow(() -> new IllegalStateException("Maker account missing"));
        BigDecimal execNotional = exec.notional().setScale(4, RoundingMode.HALF_UP);

        if (makerOrder.getSide() == OrderSide.BUY) {
            BigDecimal released = makerOrder.getLimitPrice().multiply(exec.quantity()).setScale(4, RoundingMode.HALF_UP);
            makerAccount.setReservedCash(makerAccount.getReservedCash().subtract(released));
            makerAccount.setCashBalance(makerAccount.getCashBalance().subtract(execNotional));
            makerAccount.setUpdatedAt(now);
            accountRepository.save(makerAccount);
            appendLedger(makerAccount, "TRADE_DEBIT", execNotional.negate(), released.negate(), exec.tradeId().toString(),
                    "Maker buy fill " + exec.quantity() + " " + exec.symbol() + " @ " + exec.executionPrice(), now);

            PositionEntity pos = getOrCreatePositionForUpdate(makerAccount.getId(), exec.symbol(), now);
            PositionState updated = PortfolioAccounting.applyBuyFill(pos.toState(), exec.quantity(), exec.executionPrice());
            pos.applyState(updated, now);
            positionRepository.save(pos);
        } else {
            PositionEntity pos = positionRepository.findByAccountIdAndSymbolForUpdate(makerAccount.getId(), exec.symbol())
                    .orElseThrow(() -> new IllegalStateException("Maker sell position missing"));
            PositionState updated = PortfolioAccounting.applySellFill(pos.toState(), exec.quantity(), exec.executionPrice(), true);
            pos.applyState(updated, now);
            positionRepository.save(pos);

            makerAccount.setCashBalance(makerAccount.getCashBalance().add(execNotional));
            makerAccount.setUpdatedAt(now);
            accountRepository.save(makerAccount);
            appendLedger(makerAccount, "TRADE_CREDIT", execNotional, BigDecimal.ZERO, exec.tradeId().toString(),
                    "Maker sell fill " + exec.quantity() + " " + exec.symbol() + " @ " + exec.executionPrice(), now);
        }
    }

    private PositionEntity getOrCreatePositionForUpdate(UUID accountId, String symbol, Instant now) {
        return positionRepository.findByAccountIdAndSymbolForUpdate(accountId, symbol)
                .orElseGet(() -> {
                    PositionEntity p = new PositionEntity();
                    p.setId(UUID.randomUUID());
                    p.setAccountId(accountId);
                    p.setSymbol(symbol);
                    p.setQuantity(BigDecimal.ZERO);
                    p.setReservedQuantity(BigDecimal.ZERO);
                    p.setAverageCostBasis(BigDecimal.ZERO);
                    p.setRealizedPnl(BigDecimal.ZERO);
                    p.setUpdatedAt(now);
                    return positionRepository.save(p);
                });
    }

    private void appendLedger(
            AccountEntity account,
            String entryType,
            BigDecimal cashDelta,
            BigDecimal reservedDelta,
            String referenceId,
            String description,
            Instant now
    ) {
        AccountLedgerEntryEntity entry = new AccountLedgerEntryEntity();
        entry.setId(UUID.randomUUID());
        entry.setAccountId(account.getId());
        entry.setEntryType(entryType);
        entry.setCashDelta(cashDelta);
        entry.setReservedDelta(reservedDelta);
        entry.setBalanceAfter(account.getCashBalance());
        entry.setReservedAfter(account.getReservedCash());
        entry.setReferenceId(referenceId);
        entry.setDescription(description);
        entry.setCreatedAt(now);
        ledgerRepository.save(entry);
    }

    private void capturePortfolioSnapshot(UUID accountId, Instant now) {
        AccountEntity account = accountRepository.findById(accountId).orElse(null);
        if (account == null) {
            return;
        }
        List<PositionEntity> positions = positionRepository.findByAccountIdOrderBySymbolAsc(accountId);
        Map<String, BigDecimal> prices = new HashMap<>();
        for (InstrumentEntity inst : instrumentRepository.findAllByOrderBySymbolAsc()) {
            prices.put(inst.getSymbol(), inst.getLastPrice());
        }
        BigDecimal marketValue = BigDecimal.ZERO;
        BigDecimal realized = BigDecimal.ZERO;
        BigDecimal unrealized = BigDecimal.ZERO;
        for (PositionEntity pos : positions) {
            BigDecimal mark = prices.getOrDefault(pos.getSymbol(), pos.getAverageCostBasis());
            marketValue = marketValue.add(PortfolioAccounting.computeMarketValue(pos.getQuantity(), mark));
            realized = realized.add(pos.getRealizedPnl());
            unrealized = unrealized.add(PortfolioAccounting.computeUnrealizedPnl(pos.toState(), mark));
        }
        PortfolioSnapshotEntity snap = new PortfolioSnapshotEntity();
        snap.setId(UUID.randomUUID());
        snap.setAccountId(accountId);
        snap.setCashBalance(account.getCashBalance());
        snap.setMarketValue(marketValue);
        snap.setTotalEquity(account.getCashBalance().add(marketValue));
        snap.setRealizedPnl(realized);
        snap.setUnrealizedPnl(unrealized);
        snap.setCapturedAt(now);
        snapshotRepository.save(snap);
    }

    private void rejectAndThrow(
            UUID accountId,
            String clientOrderId,
            String symbol,
            OrderSide side,
            OrderType type,
            BigDecimal quantity,
            BigDecimal limitPrice,
            BigDecimal referencePrice,
            long sequenceNumber,
            String code,
            String reason,
            boolean persistRejection
    ) {
        if (persistRejection) {
            rejectionAuditService.recordRejectedOrder(accountId, clientOrderId, symbol, side, type,
                    quantity, limitPrice, referencePrice, sequenceNumber, code, reason);
        }
        throw new BantlerException(HttpStatus.UNPROCESSABLE_ENTITY, code, reason);
    }
}
