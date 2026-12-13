package com.bantler.core.model;

import java.math.BigDecimal;
import java.util.List;

public record MatchResult(
        boolean accepted,
        OrderStatus finalStatus,
        BigDecimal filledQuantity,
        BigDecimal remainingQuantity,
        BigDecimal averageExecutionPrice,
        String rejectionCode,
        String rejectionReason,
        List<TradeExecution> executions,
        List<RestingOrder> touchedMakerOrders,
        List<OrderEventRecord> events
) {
    public static MatchResult rejected(
            OrderRequest request,
            String code,
            String reason
    ) {
        OrderEventRecord event = new OrderEventRecord(
                java.util.UUID.randomUUID(),
                request.orderId(),
                "REJECTED",
                null,
                OrderStatus.REJECTED,
                BigDecimal.ZERO,
                request.quantity() != null ? request.quantity() : BigDecimal.ZERO,
                request.limitPrice(),
                reason,
                request.submittedAt()
        );
        return new MatchResult(
                false,
                OrderStatus.REJECTED,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                null,
                code,
                reason,
                List.of(),
                List.of(),
                List.of(event)
        );
    }
}
