package com.bantler.core.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record TradeExecution(
        UUID tradeId,
        String symbol,
        UUID buyOrderId,
        UUID sellOrderId,
        UUID buyerAccountId,
        UUID sellerAccountId,
        UUID makerOrderId,
        UUID takerOrderId,
        OrderSide takerSide,
        BigDecimal executionPrice,
        BigDecimal quantity,
        BigDecimal notional,
        Instant executedAt
) {
}
