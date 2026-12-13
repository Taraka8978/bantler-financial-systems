package com.bantler.service;

import com.bantler.core.matching.MatchingEngine;
import com.bantler.core.matching.OrderBook;
import com.bantler.core.model.OrderStatus;
import com.bantler.core.model.RestingOrder;
import com.bantler.domain.entity.InstrumentEntity;
import com.bantler.domain.entity.OrderEntity;
import com.bantler.domain.repository.InstrumentRepository;
import com.bantler.domain.repository.OrderRepository;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

@Component
public class MatchingEngineRegistry {

    private final MatchingEngine engine = new MatchingEngine();
    private final AtomicLong sequenceGenerator = new AtomicLong(1);
    private final InstrumentRepository instrumentRepository;
    private final OrderRepository orderRepository;

    public MatchingEngineRegistry(
            InstrumentRepository instrumentRepository,
            OrderRepository orderRepository
    ) {
        this.instrumentRepository = instrumentRepository;
        this.orderRepository = orderRepository;
    }

    public MatchingEngine getEngine() {
        return engine;
    }

    public long nextSequence() {
        return sequenceGenerator.getAndIncrement();
    }

    public synchronized void initializeFromDatabase() {
        long maxSeq = orderRepository.findMaxSequenceNumber();
        sequenceGenerator.set(maxSeq + 1);

        List<InstrumentEntity> instruments = instrumentRepository.findAllByOrderBySymbolAsc();
        for (InstrumentEntity inst : instruments) {
            engine.registerInstrument(inst.toSpec());
        }

        List<OrderEntity> activeOrders = orderRepository.findByStatusInOrderBySequenceNumberAsc(
                List.of(OrderStatus.NEW, OrderStatus.PARTIALLY_FILLED)
        );
        for (OrderEntity order : activeOrders) {
            engine.getBook(order.getSymbol()).ifPresent(book -> book.hydrateRestingOrder(toResting(order)));
        }
    }

    public synchronized void reloadSymbolBook(String symbol) {
        instrumentRepository.findBySymbolIgnoreCase(symbol).ifPresent(inst -> {
            engine.registerInstrument(inst.toSpec());
            OrderBook book = engine.getBook(inst.getSymbol()).orElseThrow();
            List<OrderEntity> activeOrders = orderRepository.findByStatusInOrderBySequenceNumberAsc(
                    List.of(OrderStatus.NEW, OrderStatus.PARTIALLY_FILLED)
            );
            for (OrderEntity order : activeOrders) {
                if (order.getSymbol().equalsIgnoreCase(symbol)) {
                    book.hydrateRestingOrder(toResting(order));
                }
            }
        });
    }

    private static RestingOrder toResting(OrderEntity order) {
        return new RestingOrder(
                order.getId(),
                order.getClientOrderId(),
                order.getAccountId(),
                order.getSymbol(),
                order.getSide(),
                order.getLimitPrice(),
                order.getQuantity(),
                order.getRemainingQuantity(),
                order.getSequenceNumber(),
                order.getCreatedAt()
        );
    }
}
