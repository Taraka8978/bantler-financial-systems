package com.bantler.core.model;

import java.math.BigDecimal;

public record OrderBookLevel(
        BigDecimal price,
        BigDecimal totalQuantity,
        int orderCount
) {
}
