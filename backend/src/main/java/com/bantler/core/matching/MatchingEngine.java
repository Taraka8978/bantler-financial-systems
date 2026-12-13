package com.bantler.core.matching;

import com.bantler.core.model.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Multi-instrument registry and coordinator for Bantler Core order books.
 */
public final class MatchingEngine {

    private final Map<String, OrderBook> books = new ConcurrentHashMap<>();
    private final SelfTradePolicy selfTradePolicy;

    public MatchingEngine() {
        this(SelfTradePolicy.REJECT_INCOMING);
    }

    public MatchingEngine(SelfTradePolicy selfTradePolicy) {
        this.selfTradePolicy = Objects.requireNonNull(selfTradePolicy);
    }

    public void registerInstrument(InstrumentSpec spec) {
        books.put(spec.symbol(), new OrderBook(spec, selfTradePolicy));
    }

    public Optional<OrderBook> getBook(String symbol) {
        return Optional.ofNullable(books.get(symbol));
    }

    public MatchResult submit(OrderRequest request) {
        OrderBook book = books.get(request.symbol());
        if (book == null) {
            return MatchResult.rejected(request, "UNKNOWN_INSTRUMENT",
                    "Unsupported instrument symbol: " + request.symbol());
        }
        return book.submit(request);
    }

    public Optional<OrderEventRecord> cancel(String symbol, UUID orderId, UUID accountId, Instant cancelledAt) {
        OrderBook book = books.get(symbol);
        if (book == null) {
            return Optional.empty();
        }
        return book.cancel(orderId, accountId, cancelledAt);
    }

    public OrderBookSnapshot snapshot(String symbol, int maxLevels, Instant asOf) {
        OrderBook book = books.get(symbol);
        if (book == null) {
            throw new IllegalArgumentException("Unknown instrument: " + symbol);
        }
        return book.snapshot(maxLevels, asOf);
    }

    public BigDecimal estimateMarketBuyNotional(String symbol, BigDecimal quantity, UUID excludeAccountId) {
        OrderBook book = books.get(symbol);
        if (book == null) {
            return BigDecimal.ZERO;
        }
        return book.estimateMarketBuyNotional(quantity, excludeAccountId);
    }
}
