package com.bantler.core.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

public final class RestingOrder {
    private final UUID orderId;
    private final String clientOrderId;
    private final UUID accountId;
    private final String symbol;
    private final OrderSide side;
    private final BigDecimal limitPrice;
    private final BigDecimal originalQuantity;
    private BigDecimal remainingQuantity;
    private final long sequenceNumber;
    private final Instant createdAt;

    public RestingOrder(
            UUID orderId,
            String clientOrderId,
            UUID accountId,
            String symbol,
            OrderSide side,
            BigDecimal limitPrice,
            BigDecimal originalQuantity,
            BigDecimal remainingQuantity,
            long sequenceNumber,
            Instant createdAt
    ) {
        this.orderId = Objects.requireNonNull(orderId);
        this.clientOrderId = Objects.requireNonNull(clientOrderId);
        this.accountId = Objects.requireNonNull(accountId);
        this.symbol = Objects.requireNonNull(symbol);
        this.side = Objects.requireNonNull(side);
        this.limitPrice = Objects.requireNonNull(limitPrice);
        this.originalQuantity = Objects.requireNonNull(originalQuantity);
        this.remainingQuantity = Objects.requireNonNull(remainingQuantity);
        this.sequenceNumber = sequenceNumber;
        this.createdAt = Objects.requireNonNull(createdAt);
    }

    public UUID getOrderId() {
        return orderId;
    }

    public String getClientOrderId() {
        return clientOrderId;
    }

    public UUID getAccountId() {
        return accountId;
    }

    public String getSymbol() {
        return symbol;
    }

    public OrderSide getSide() {
        return side;
    }

    public BigDecimal getLimitPrice() {
        return limitPrice;
    }

    public BigDecimal getOriginalQuantity() {
        return originalQuantity;
    }

    public BigDecimal getRemainingQuantity() {
        return remainingQuantity;
    }

    public long getSequenceNumber() {
        return sequenceNumber;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public BigDecimal getFilledQuantity() {
        return originalQuantity.subtract(remainingQuantity);
    }

    public void reduceRemaining(BigDecimal filled) {
        if (filled.compareTo(BigDecimal.ZERO) <= 0 || filled.compareTo(remainingQuantity) > 0) {
            throw new IllegalArgumentException("Invalid fill quantity: " + filled);
        }
        this.remainingQuantity = this.remainingQuantity.subtract(filled);
    }

    public RestingOrder copy() {
        return new RestingOrder(
                orderId,
                clientOrderId,
                accountId,
                symbol,
                side,
                limitPrice,
                originalQuantity,
                remainingQuantity,
                sequenceNumber,
                createdAt
        );
    }
}
