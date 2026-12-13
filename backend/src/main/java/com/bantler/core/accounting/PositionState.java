package com.bantler.core.accounting;

import java.math.BigDecimal;
import java.util.Objects;

/**
 * Pure value representation of a long-only position's accounting state.
 */
public record PositionState(
        BigDecimal quantity,
        BigDecimal reservedQuantity,
        BigDecimal averageCostBasis,
        BigDecimal realizedPnl
) {
    public PositionState {
        Objects.requireNonNull(quantity);
        Objects.requireNonNull(reservedQuantity);
        Objects.requireNonNull(averageCostBasis);
        Objects.requireNonNull(realizedPnl);
    }

    public static PositionState empty() {
        return new PositionState(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO);
    }

    public BigDecimal availableQuantity() {
        return quantity.subtract(reservedQuantity);
    }
}
