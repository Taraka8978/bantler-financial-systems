package com.bantler.core.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record OrderBookSnapshot(
        String symbol,
        List<OrderBookLevel> bids,
        List<OrderBookLevel> asks,
        BigDecimal bestBid,
        BigDecimal bestAsk,
        BigDecimal spread,
        BigDecimal midpoint,
        Instant asOf
) {
}
