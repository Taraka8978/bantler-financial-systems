package com.bantler.core.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public record OrderRequest(
        UUID orderId,
        String clientOrderId,
        UUID accountId,
        String symbol,
        OrderSide side,
        OrderType type,
        BigDecimal quantity,
        BigDecimal limitPrice,
        Instant submittedAt,
        long sequenceNumber
) {
    public OrderRequest {
        Objects.requireNonNull(orderId, "orderId is required");
        Objects.requireNonNull(clientOrderId, "clientOrderId is required");
        Objects.requireNonNull(accountId, "accountId is required");
        Objects.requireNonNull(symbol, "symbol is required");
        Objects.requireNonNull(side, "side is required");
        Objects.requireNonNull(type, "type is required");
        Objects.requireNonNull(submittedAt, "submittedAt is required");
    }
}
