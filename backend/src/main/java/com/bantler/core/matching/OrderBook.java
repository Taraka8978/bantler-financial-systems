package com.bantler.core.matching;

import com.bantler.core.model.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Single-instrument price-time (FIFO) limit order book.
 * Thread-safe per instrument via an explicit ReentrantLock.
 */
public final class OrderBook {

    private final InstrumentSpec spec;
    private final SelfTradePolicy selfTradePolicy;
    private final ReentrantLock lock = new ReentrantLock();

    private final TreeMap<BigDecimal, ArrayDeque<RestingOrder>> bids =
            new TreeMap<>(Comparator.reverseOrder());
    private final TreeMap<BigDecimal, ArrayDeque<RestingOrder>> asks =
            new TreeMap<>(BigDecimal::compareTo);

    private final Map<UUID, RestingOrder> restingById = new HashMap<>();
    private final Set<UUID> seenOrderIds = new HashSet<>();
    private final Set<String> seenClientKeys = new HashSet<>();

    public OrderBook(InstrumentSpec spec) {
        this(spec, SelfTradePolicy.REJECT_INCOMING);
    }

    public OrderBook(InstrumentSpec spec, SelfTradePolicy selfTradePolicy) {
        this.spec = Objects.requireNonNull(spec);
        this.selfTradePolicy = Objects.requireNonNull(selfTradePolicy);
    }

    public InstrumentSpec getSpec() {
        return spec;
    }

    /**
     * Rehydrates an existing resting order from persistent storage on startup.
     */
    public void hydrateRestingOrder(RestingOrder order) {
        lock.lock();
        try {
            if (!order.getSymbol().equals(spec.symbol())) {
                throw new IllegalArgumentException("Symbol mismatch during hydration");
            }
            if (order.getRemainingQuantity().compareTo(BigDecimal.ZERO) <= 0) {
                return;
            }
            seenOrderIds.add(order.getOrderId());
            seenClientKeys.add(clientKey(order.getAccountId(), order.getClientOrderId()));
            addToBook(order);
        } finally {
            lock.unlock();
        }
    }

    public MatchResult submit(OrderRequest request) {
        lock.lock();
        try {
            if (!spec.active()) {
                return MatchResult.rejected(request, "INSTRUMENT_INACTIVE",
                        "Instrument " + spec.symbol() + " is not active for trading.");
            }
            if (!request.symbol().equals(spec.symbol())) {
                return MatchResult.rejected(request, "SYMBOL_MISMATCH",
                        "Order symbol does not match book symbol.");
            }
            if (seenOrderIds.contains(request.orderId())) {
                return MatchResult.rejected(request, "DUPLICATE_ORDER_ID",
                        "Order ID has already been processed.");
            }
            String cKey = clientKey(request.accountId(), request.clientOrderId());
            if (seenClientKeys.contains(cKey)) {
                return MatchResult.rejected(request, "DUPLICATE_CLIENT_ORDER_ID",
                        "Duplicate clientOrderId for this account.");
            }
            if (!spec.isValidQuantity(request.quantity())) {
                return MatchResult.rejected(request, "INVALID_QUANTITY",
                        "Quantity must be positive and a multiple of lotSize " + spec.lotSize());
            }
            if (request.type() == OrderType.LIMIT) {
                if (!spec.isValidPrice(request.limitPrice())) {
                    return MatchResult.rejected(request, "INVALID_PRICE",
                            "Limit price must be positive and a multiple of tickSize " + spec.tickSize());
                }
            } else if (request.limitPrice() != null) {
                return MatchResult.rejected(request, "INVALID_MARKET_PRICE",
                        "Market orders must not specify a limit price.");
            }

            BigDecimal normalizedQty = request.quantity().setScale(spec.quantityScale(), RoundingMode.UNNECESSARY);
            BigDecimal normalizedPrice = request.limitPrice() != null
                    ? request.limitPrice().setScale(spec.priceScale(), RoundingMode.UNNECESSARY)
                    : null;

            TreeMap<BigDecimal, ArrayDeque<RestingOrder>> contraBook =
                    request.side() == OrderSide.BUY ? asks : bids;

            if (selfTradePolicy == SelfTradePolicy.REJECT_INCOMING
                    && wouldSelfTrade(request, normalizedQty, normalizedPrice, contraBook)) {
                return MatchResult.rejected(request, "SELF_TRADE_PREVENTED",
                        "Incoming order would match against a resting order from the same account.");
            }

            seenOrderIds.add(request.orderId());
            seenClientKeys.add(cKey);

            List<TradeExecution> executions = new ArrayList<>();
            List<RestingOrder> touchedMakers = new ArrayList<>();
            List<OrderEventRecord> events = new ArrayList<>();

            events.add(new OrderEventRecord(
                    UUID.randomUUID(),
                    request.orderId(),
                    "ACCEPTED",
                    null,
                    OrderStatus.NEW,
                    BigDecimal.ZERO,
                    normalizedQty,
                    normalizedPrice,
                    "Order accepted by Bantler Core matching engine",
                    request.submittedAt()
            ));

            BigDecimal remaining = normalizedQty;
            BigDecimal totalFilled = BigDecimal.ZERO;
            BigDecimal totalNotional = BigDecimal.ZERO;

            while (remaining.compareTo(BigDecimal.ZERO) > 0 && !contraBook.isEmpty()) {
                Map.Entry<BigDecimal, ArrayDeque<RestingOrder>> bestEntry = contraBook.firstEntry();
                BigDecimal bestPrice = bestEntry.getKey();

                if (!isPriceCompatible(request.side(), request.type(), normalizedPrice, bestPrice)) {
                    break;
                }

                ArrayDeque<RestingOrder> levelQueue = bestEntry.getValue();
                while (remaining.compareTo(BigDecimal.ZERO) > 0 && !levelQueue.isEmpty()) {
                    RestingOrder maker = levelQueue.peekFirst();
                    BigDecimal fillQty = remaining.min(maker.getRemainingQuantity());
                    BigDecimal execPrice = maker.getLimitPrice();
                    BigDecimal notional = execPrice.multiply(fillQty);

                    OrderStatus makerPrevStatus = maker.getFilledQuantity().compareTo(BigDecimal.ZERO) > 0
                            ? OrderStatus.PARTIALLY_FILLED
                            : OrderStatus.NEW;

                    maker.reduceRemaining(fillQty);
                    remaining = remaining.subtract(fillQty);
                    totalFilled = totalFilled.add(fillQty);
                    totalNotional = totalNotional.add(notional);

                    UUID buyOrderId = request.side() == OrderSide.BUY ? request.orderId() : maker.getOrderId();
                    UUID sellOrderId = request.side() == OrderSide.SELL ? request.orderId() : maker.getOrderId();
                    UUID buyerAccountId = request.side() == OrderSide.BUY ? request.accountId() : maker.getAccountId();
                    UUID sellerAccountId = request.side() == OrderSide.SELL ? request.accountId() : maker.getAccountId();

                    executions.add(new TradeExecution(
                            UUID.randomUUID(),
                            spec.symbol(),
                            buyOrderId,
                            sellOrderId,
                            buyerAccountId,
                            sellerAccountId,
                            maker.getOrderId(),
                            request.orderId(),
                            request.side(),
                            execPrice,
                            fillQty,
                            notional,
                            request.submittedAt()
                    ));

                    OrderStatus makerNewStatus = maker.getRemainingQuantity().compareTo(BigDecimal.ZERO) == 0
                            ? OrderStatus.FILLED
                            : OrderStatus.PARTIALLY_FILLED;

                    events.add(new OrderEventRecord(
                            UUID.randomUUID(),
                            maker.getOrderId(),
                            makerNewStatus == OrderStatus.FILLED ? "FILLED" : "PARTIAL_FILL",
                            makerPrevStatus,
                            makerNewStatus,
                            maker.getFilledQuantity(),
                            maker.getRemainingQuantity(),
                            execPrice,
                            "Matched against incoming order " + request.orderId(),
                            request.submittedAt()
                    ));

                    if (maker.getRemainingQuantity().compareTo(BigDecimal.ZERO) == 0) {
                        levelQueue.pollFirst();
                        restingById.remove(maker.getOrderId());
                    }
                    touchedMakers.add(maker.copy());
                }

                if (levelQueue.isEmpty()) {
                    contraBook.remove(bestPrice);
                }
            }

            OrderStatus finalStatus;
            if (remaining.compareTo(BigDecimal.ZERO) == 0) {
                finalStatus = OrderStatus.FILLED;
                events.add(new OrderEventRecord(
                        UUID.randomUUID(),
                        request.orderId(),
                        "FILLED",
                        totalFilled.compareTo(normalizedQty) == 0 ? OrderStatus.NEW : OrderStatus.PARTIALLY_FILLED,
                        OrderStatus.FILLED,
                        totalFilled,
                        BigDecimal.ZERO,
                        totalNotional.divide(totalFilled, spec.priceScale() + 4, RoundingMode.HALF_UP),
                        "Order completely filled",
                        request.submittedAt()
                ));
            } else if (request.type() == OrderType.MARKET) {
                OrderStatus prev = totalFilled.compareTo(BigDecimal.ZERO) > 0
                        ? OrderStatus.PARTIALLY_FILLED
                        : OrderStatus.NEW;
                finalStatus = OrderStatus.CANCELLED;
                events.add(new OrderEventRecord(
                        UUID.randomUUID(),
                        request.orderId(),
                        "CANCELLED",
                        prev,
                        OrderStatus.CANCELLED,
                        totalFilled,
                        remaining,
                        null,
                        totalFilled.compareTo(BigDecimal.ZERO) > 0
                                ? "Market order partially filled; unfilled remainder cancelled per MVP policy"
                                : "Market order unfilled; no contra liquidity available",
                        request.submittedAt()
                ));
            } else {
                finalStatus = totalFilled.compareTo(BigDecimal.ZERO) > 0
                        ? OrderStatus.PARTIALLY_FILLED
                        : OrderStatus.NEW;
                RestingOrder resting = new RestingOrder(
                        request.orderId(),
                        request.clientOrderId(),
                        request.accountId(),
                        spec.symbol(),
                        request.side(),
                        normalizedPrice,
                        normalizedQty,
                        remaining,
                        request.sequenceNumber(),
                        request.submittedAt()
                );
                addToBook(resting);
                if (finalStatus == OrderStatus.PARTIALLY_FILLED) {
                    events.add(new OrderEventRecord(
                            UUID.randomUUID(),
                            request.orderId(),
                            "PARTIAL_FILL",
                            OrderStatus.NEW,
                            OrderStatus.PARTIALLY_FILLED,
                            totalFilled,
                            remaining,
                            totalNotional.divide(totalFilled, spec.priceScale() + 4, RoundingMode.HALF_UP),
                            "Limit order partially filled; remainder resting on book",
                            request.submittedAt()
                    ));
                }
            }

            BigDecimal avgExecPrice = totalFilled.compareTo(BigDecimal.ZERO) > 0
                    ? totalNotional.divide(totalFilled, spec.priceScale() + 4, RoundingMode.HALF_UP)
                    : null;

            return new MatchResult(
                    true,
                    finalStatus,
                    totalFilled,
                    finalStatus == OrderStatus.CANCELLED ? BigDecimal.ZERO : remaining,
                    avgExecPrice,
                    null,
                    null,
                    List.copyOf(executions),
                    List.copyOf(touchedMakers),
                    List.copyOf(events)
            );
        } finally {
            lock.unlock();
        }
    }

    public Optional<OrderEventRecord> cancel(UUID orderId, UUID requestingAccountId, Instant cancelledAt) {
        lock.lock();
        try {
            RestingOrder resting = restingById.get(orderId);
            if (resting == null) {
                return Optional.empty();
            }
            if (!resting.getAccountId().equals(requestingAccountId)) {
                return Optional.empty();
            }
            restingById.remove(orderId);
            TreeMap<BigDecimal, ArrayDeque<RestingOrder>> sideBook =
                    resting.getSide() == OrderSide.BUY ? bids : asks;
            ArrayDeque<RestingOrder> queue = sideBook.get(resting.getLimitPrice());
            if (queue != null) {
                queue.removeIf(o -> o.getOrderId().equals(orderId));
                if (queue.isEmpty()) {
                    sideBook.remove(resting.getLimitPrice());
                }
            }
            OrderStatus prevStatus = resting.getFilledQuantity().compareTo(BigDecimal.ZERO) > 0
                    ? OrderStatus.PARTIALLY_FILLED
                    : OrderStatus.NEW;
            return Optional.of(new OrderEventRecord(
                    UUID.randomUUID(),
                    orderId,
                    "CANCELLED",
                    prevStatus,
                    OrderStatus.CANCELLED,
                    resting.getFilledQuantity(),
                    resting.getRemainingQuantity(),
                    resting.getLimitPrice(),
                    "Cancelled by account owner",
                    cancelledAt
            ));
        } finally {
            lock.unlock();
        }
    }

    /**
     * Cancels all active orders belonging to a specific account (used for simulator liquidity refresh).
     */
    public List<RestingOrder> removeAllByAccount(UUID accountId) {
        lock.lock();
        try {
            List<RestingOrder> removed = new ArrayList<>();
            Iterator<Map.Entry<UUID, RestingOrder>> it = restingById.entrySet().iterator();
            while (it.hasNext()) {
                RestingOrder order = it.next().getValue();
                if (order.getAccountId().equals(accountId)) {
                    removed.add(order.copy());
                    it.remove();
                    TreeMap<BigDecimal, ArrayDeque<RestingOrder>> sideBook =
                            order.getSide() == OrderSide.BUY ? bids : asks;
                    ArrayDeque<RestingOrder> queue = sideBook.get(order.getLimitPrice());
                    if (queue != null) {
                        queue.removeIf(o -> o.getOrderId().equals(order.getOrderId()));
                        if (queue.isEmpty()) {
                            sideBook.remove(order.getLimitPrice());
                        }
                    }
                }
            }
            return removed;
        } finally {
            lock.unlock();
        }
    }

    /**
     * Estimates the maximum cash notional required to fill a BUY MARKET order against current asks.
     */
    public BigDecimal estimateMarketBuyNotional(BigDecimal quantity, UUID excludeAccountId) {
        lock.lock();
        try {
            BigDecimal remaining = quantity;
            BigDecimal notional = BigDecimal.ZERO;
            for (Map.Entry<BigDecimal, ArrayDeque<RestingOrder>> entry : asks.entrySet()) {
                for (RestingOrder maker : entry.getValue()) {
                    if (selfTradePolicy == SelfTradePolicy.REJECT_INCOMING
                            && maker.getAccountId().equals(excludeAccountId)) {
                        continue;
                    }
                    BigDecimal take = remaining.min(maker.getRemainingQuantity());
                    notional = notional.add(entry.getKey().multiply(take));
                    remaining = remaining.subtract(take);
                    if (remaining.compareTo(BigDecimal.ZERO) == 0) {
                        return notional;
                    }
                }
            }
            return notional;
        } finally {
            lock.unlock();
        }
    }

    public OrderBookSnapshot snapshot(int maxLevels, Instant asOf) {
        lock.lock();
        try {
            List<OrderBookLevel> bidLevels = aggregateLevels(bids, maxLevels);
            List<OrderBookLevel> askLevels = aggregateLevels(asks, maxLevels);
            BigDecimal bestBid = bidLevels.isEmpty() ? null : bidLevels.getFirst().price();
            BigDecimal bestAsk = askLevels.isEmpty() ? null : askLevels.getFirst().price();
            BigDecimal spread = (bestBid != null && bestAsk != null) ? bestAsk.subtract(bestBid) : null;
            BigDecimal midpoint = (bestBid != null && bestAsk != null)
                    ? bestBid.add(bestAsk).divide(BigDecimal.valueOf(2), spec.priceScale() + 1, RoundingMode.HALF_UP)
                    : null;
            return new OrderBookSnapshot(spec.symbol(), bidLevels, askLevels, bestBid, bestAsk, spread, midpoint, asOf);
        } finally {
            lock.unlock();
        }
    }

    private List<OrderBookLevel> aggregateLevels(TreeMap<BigDecimal, ArrayDeque<RestingOrder>> sideBook, int maxLevels) {
        List<OrderBookLevel> result = new ArrayList<>();
        int count = 0;
        for (Map.Entry<BigDecimal, ArrayDeque<RestingOrder>> entry : sideBook.entrySet()) {
            if (count >= maxLevels) {
                break;
            }
            BigDecimal qty = BigDecimal.ZERO;
            for (RestingOrder order : entry.getValue()) {
                qty = qty.add(order.getRemainingQuantity());
            }
            if (qty.compareTo(BigDecimal.ZERO) > 0) {
                result.add(new OrderBookLevel(entry.getKey(), qty, entry.getValue().size()));
                count++;
            }
        }
        return result;
    }

    private boolean wouldSelfTrade(
            OrderRequest request,
            BigDecimal targetQty,
            BigDecimal limitPrice,
            TreeMap<BigDecimal, ArrayDeque<RestingOrder>> contraBook
    ) {
        BigDecimal remaining = targetQty;
        for (Map.Entry<BigDecimal, ArrayDeque<RestingOrder>> entry : contraBook.entrySet()) {
            if (!isPriceCompatible(request.side(), request.type(), limitPrice, entry.getKey())) {
                break;
            }
            for (RestingOrder maker : entry.getValue()) {
                if (maker.getAccountId().equals(request.accountId())) {
                    return true;
                }
                remaining = remaining.subtract(maker.getRemainingQuantity());
                if (remaining.compareTo(BigDecimal.ZERO) <= 0) {
                    return false;
                }
            }
        }
        return false;
    }

    private static boolean isPriceCompatible(
            OrderSide side,
            OrderType type,
            BigDecimal limitPrice,
            BigDecimal contraPrice
    ) {
        if (type == OrderType.MARKET) {
            return true;
        }
        if (side == OrderSide.BUY) {
            return contraPrice.compareTo(limitPrice) <= 0;
        }
        return contraPrice.compareTo(limitPrice) >= 0;
    }

    private void addToBook(RestingOrder order) {
        restingById.put(order.getOrderId(), order);
        TreeMap<BigDecimal, ArrayDeque<RestingOrder>> sideBook =
                order.getSide() == OrderSide.BUY ? bids : asks;
        sideBook.computeIfAbsent(order.getLimitPrice(), ignored -> new ArrayDeque<>()).addLast(order);
    }

    private static String clientKey(UUID accountId, String clientOrderId) {
        return accountId + "::" + clientOrderId;
    }
}
