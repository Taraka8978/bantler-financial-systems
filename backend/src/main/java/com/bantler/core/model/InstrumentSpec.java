package com.bantler.core.model;

import java.math.BigDecimal;
import java.util.Objects;

/**
 * Immutable instrument trading constraints enforced by the Bantler Core matching engine.
 */
public record InstrumentSpec(
        String symbol,
        BigDecimal tickSize,
        BigDecimal lotSize,
        int priceScale,
        int quantityScale,
        boolean active
) {
    public InstrumentSpec {
        Objects.requireNonNull(symbol, "symbol must not be null");
        Objects.requireNonNull(tickSize, "tickSize must not be null");
        Objects.requireNonNull(lotSize, "lotSize must not be null");
        if (tickSize.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("tickSize must be positive");
        }
        if (lotSize.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("lotSize must be positive");
        }
        if (priceScale < 0 || quantityScale < 0) {
            throw new IllegalArgumentException("scales must be non-negative");
        }
    }

    public boolean isValidPrice(BigDecimal price) {
        if (price == null || price.compareTo(BigDecimal.ZERO) <= 0) {
            return false;
        }
        return price.remainder(tickSize).compareTo(BigDecimal.ZERO) == 0;
    }

    public boolean isValidQuantity(BigDecimal quantity) {
        if (quantity == null || quantity.compareTo(BigDecimal.ZERO) <= 0) {
            return false;
        }
        return quantity.remainder(lotSize).compareTo(BigDecimal.ZERO) == 0;
    }
}
