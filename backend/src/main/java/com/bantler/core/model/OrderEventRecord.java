package com.bantler.core.model;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record OrderEventRecord(
        UUID eventId,
        UUID orderId,
        String eventType,
        OrderStatus previousStatus,
        OrderStatus newStatus,
        BigDecimal filledQuantity,
        BigDecimal remainingQuantity,
        BigDecimal price,
        String reason,
        Instant occurredAt
) {
}
