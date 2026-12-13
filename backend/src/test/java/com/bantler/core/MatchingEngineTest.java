package com.bantler.core;

import com.bantler.core.matching.MatchingEngine;
import com.bantler.core.matching.OrderBook;
import com.bantler.core.model.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

class MatchingEngineTest {

    private static final InstrumentSpec BTL_TECH = new InstrumentSpec(
            "BTLT",
            new BigDecimal("0.05"),
            new BigDecimal("1"),
            2,
            0,
            true
    );

    private MatchingEngine engine;
    private UUID accountA;
    private UUID accountB;
    private UUID accountC;
    private AtomicLong seq;

    @BeforeEach
    void setUp() {
        engine = new MatchingEngine();
        engine.registerInstrument(BTL_TECH);
        accountA = UUID.randomUUID();
        accountB = UUID.randomUUID();
        accountC = UUID.randomUUID();
        seq = new AtomicLong(1);
    }

    private OrderRequest limit(UUID accountId, OrderSide side, String qty, String price, String clientOrderId) {
        return new OrderRequest(
                UUID.randomUUID(),
                clientOrderId,
                accountId,
                "BTLT",
                side,
                OrderType.LIMIT,
                new BigDecimal(qty),
                new BigDecimal(price),
                Instant.parse("2026-12-11T10:00:00Z").plusSeconds(seq.get()),
                seq.getAndIncrement()
        );
    }

    private OrderRequest market(UUID accountId, OrderSide side, String qty, String clientOrderId) {
        return new OrderRequest(
                UUID.randomUUID(),
                clientOrderId,
                accountId,
                "BTLT",
                side,
                OrderType.MARKET,
                new BigDecimal(qty),
                null,
                Instant.parse("2026-12-11T10:00:00Z").plusSeconds(seq.get()),
                seq.getAndIncrement()
        );
    }

    @Test
    void emptyBookRestsLimitAndCancelsMarket() {
        MatchResult limitRes = engine.submit(limit(accountA, OrderSide.BUY, "10", "100.00", "c1"));
        assertThat(limitRes.accepted()).isTrue();
        assertThat(limitRes.finalStatus()).isEqualTo(OrderStatus.NEW);
        assertThat(limitRes.remainingQuantity()).isEqualByComparingTo("10");
        assertThat(limitRes.executions()).isEmpty();

        MatchResult marketSell = engine.submit(market(accountB, OrderSide.SELL, "5", "c2"));
        // Buy order exists on book at 100.00, so market sell fills 5!
        assertThat(marketSell.finalStatus()).isEqualTo(OrderStatus.FILLED);
        assertThat(marketSell.filledQuantity()).isEqualByComparingTo("5");

        // Now market buy on empty ask side cancels cleanly without resting
        MatchResult emptyMarketBuy = engine.submit(market(accountB, OrderSide.BUY, "5", "c3"));
        assertThat(emptyMarketBuy.accepted()).isTrue();
        assertThat(emptyMarketBuy.finalStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(emptyMarketBuy.filledQuantity()).isEqualByComparingTo("0");
        assertThat(emptyMarketBuy.remainingQuantity()).isEqualByComparingTo("0");
    }

    @Test
    void enforcesPriceTimePriorityAndFifoAtSamePrice() {
        OrderRequest sellHigh = limit(accountA, OrderSide.SELL, "5", "102.00", "s-high");
        OrderRequest sellBestFirst = limit(accountA, OrderSide.SELL, "4", "101.00", "s-best-1");
        OrderRequest sellBestSecond = limit(accountC, OrderSide.SELL, "6", "101.00", "s-best-2");

        engine.submit(sellHigh);
        engine.submit(sellBestFirst);
        engine.submit(sellBestSecond);

        // Buy 7 @ 102.00 should hit 101.00 FIFO first (4 from sellBestFirst, 3 from sellBestSecond)
        MatchResult buy = engine.submit(limit(accountB, OrderSide.BUY, "7", "102.00", "b1"));
        assertThat(buy.finalStatus()).isEqualTo(OrderStatus.FILLED);
        assertThat(buy.executions()).hasSize(2);
        assertThat(buy.executions().get(0).makerOrderId()).isEqualTo(sellBestFirst.orderId());
        assertThat(buy.executions().get(0).quantity()).isEqualByComparingTo("4");
        assertThat(buy.executions().get(0).executionPrice()).isEqualByComparingTo("101.00");

        assertThat(buy.executions().get(1).makerOrderId()).isEqualTo(sellBestSecond.orderId());
        assertThat(buy.executions().get(1).quantity()).isEqualByComparingTo("3");
        assertThat(buy.executions().get(1).executionPrice()).isEqualByComparingTo("101.00");

        OrderBookSnapshot snap = engine.snapshot("BTLT", 10, Instant.now());
        assertThat(snap.asks()).hasSize(2);
        assertThat(snap.asks().get(0).price()).isEqualByComparingTo("101.00");
        assertThat(snap.asks().get(0).totalQuantity()).isEqualByComparingTo("3");
        assertThat(snap.asks().get(1).price()).isEqualByComparingTo("102.00");
        assertThat(snap.asks().get(1).totalQuantity()).isEqualByComparingTo("5");
    }

    @Test
    void partialFillLimitRestsRemainderAndCanBeCancelledWithoutErasingTrades() {
        engine.submit(limit(accountA, OrderSide.SELL, "4", "100.00", "s1"));
        OrderRequest bigBuy = limit(accountB, OrderSide.BUY, "10", "100.00", "b1");
        MatchResult res = engine.submit(bigBuy);

        assertThat(res.finalStatus()).isEqualTo(OrderStatus.PARTIALLY_FILLED);
        assertThat(res.filledQuantity()).isEqualByComparingTo("4");
        assertThat(res.remainingQuantity()).isEqualByComparingTo("6");
        assertThat(res.executions()).hasSize(1);

        Optional<OrderEventRecord> cancelEvent = engine.cancel("BTLT", bigBuy.orderId(), accountB, Instant.now());
        assertThat(cancelEvent).isPresent();
        assertThat(cancelEvent.get().newStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(cancelEvent.get().filledQuantity()).isEqualByComparingTo("4");
        assertThat(cancelEvent.get().remainingQuantity()).isEqualByComparingTo("6");

        OrderBookSnapshot snap = engine.snapshot("BTLT", 5, Instant.now());
        assertThat(snap.bids()).isEmpty();
    }

    @Test
    void marketOrderSweepsMultipleLevelsAndCancelsUnfilledRemainder() {
        engine.submit(limit(accountA, OrderSide.SELL, "3", "100.00", "s1"));
        engine.submit(limit(accountA, OrderSide.SELL, "4", "101.50", "s2"));

        MatchResult mktBuy = engine.submit(market(accountB, OrderSide.BUY, "10", "m1"));
        assertThat(mktBuy.accepted()).isTrue();
        assertThat(mktBuy.finalStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(mktBuy.filledQuantity()).isEqualByComparingTo("7");
        assertThat(mktBuy.remainingQuantity()).isEqualByComparingTo("0");
        assertThat(mktBuy.executions()).hasSize(2);

        OrderBookSnapshot snap = engine.snapshot("BTLT", 5, Instant.now());
        assertThat(snap.asks()).isEmpty();
        assertThat(snap.bids()).isEmpty();
    }

    @Test
    void rejectsInvalidTickLotDuplicateIdsAndSelfTrade() {
        // Invalid tick size (0.03 not divisible by 0.05)
        MatchResult badTick = engine.submit(limit(accountA, OrderSide.BUY, "5", "100.03", "bad-tick"));
        assertThat(badTick.accepted()).isFalse();
        assertThat(badTick.rejectionCode()).isEqualTo("INVALID_PRICE");

        // Invalid lot size (1.5 not divisible by 1)
        MatchResult badLot = engine.submit(limit(accountA, OrderSide.BUY, "1.5", "100.00", "bad-lot"));
        assertThat(badLot.accepted()).isFalse();
        assertThat(badLot.rejectionCode()).isEqualTo("INVALID_QUANTITY");

        // Market order with explicit price
        OrderRequest badMkt = new OrderRequest(
                UUID.randomUUID(), "bad-mkt", accountA, "BTLT",
                OrderSide.BUY, OrderType.MARKET, new BigDecimal("5"), new BigDecimal("100.00"),
                Instant.now(), seq.getAndIncrement()
        );
        assertThat(engine.submit(badMkt).rejectionCode()).isEqualTo("INVALID_MARKET_PRICE");

        // Duplicate clientOrderId
        OrderRequest first = limit(accountA, OrderSide.BUY, "5", "100.00", "dup-client");
        assertThat(engine.submit(first).accepted()).isTrue();
        OrderRequest dupClient = limit(accountA, OrderSide.BUY, "5", "100.00", "dup-client");
        assertThat(engine.submit(dupClient).rejectionCode()).isEqualTo("DUPLICATE_CLIENT_ORDER_ID");

        // Self-trade prevention
        OrderRequest selfCross = limit(accountA, OrderSide.SELL, "2", "100.00", "self-sell");
        MatchResult selfRes = engine.submit(selfCross);
        assertThat(selfRes.accepted()).isFalse();
        assertThat(selfRes.rejectionCode()).isEqualTo("SELF_TRADE_PREVENTED");
    }

    @Test
    void concurrentOrderSubmissionsMaintainConsistentQuantities() throws Exception {
        OrderBook book = engine.getBook("BTLT").orElseThrow();
        // Seed 100 units on ask side across 10 orders
        for (int i = 0; i < 10; i++) {
            book.submit(limit(accountA, OrderSide.SELL, "10", "100.00", "seed-" + i));
        }

        int threads = 16;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        List<Future<MatchResult>> futures = new ArrayList<>();
        for (int i = 0; i < 20; i++) {
            final int idx = i;
            futures.add(pool.submit(() ->
                    book.submit(limit(accountB, OrderSide.BUY, "5", "100.00", "conc-" + idx))
            ));
        }
        pool.shutdown();
        assertThat(pool.awaitTermination(10, TimeUnit.SECONDS)).isTrue();

        BigDecimal totalFilled = BigDecimal.ZERO;
        for (Future<MatchResult> f : futures) {
            MatchResult r = f.get();
            assertThat(r.accepted()).isTrue();
            totalFilled = totalFilled.add(r.filledQuantity());
        }
        // Exactly 100 units were available on the ask side; total filled across all 20 concurrent buys must be 100
        assertThat(totalFilled).isEqualByComparingTo("100");
        assertThat(book.snapshot(10, Instant.now()).asks()).isEmpty();
    }
}
