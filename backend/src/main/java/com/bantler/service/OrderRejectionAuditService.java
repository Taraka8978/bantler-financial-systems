package com.bantler.service;

import com.bantler.core.model.OrderSide;
import com.bantler.core.model.OrderStatus;
import com.bantler.core.model.OrderType;
import com.bantler.domain.entity.OrderEntity;
import com.bantler.domain.entity.OrderEventEntity;
import com.bantler.domain.repository.OrderEventRepository;
import com.bantler.domain.repository.OrderRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Service
public class OrderRejectionAuditService {

    private final OrderRepository orderRepository;
    private final OrderEventRepository orderEventRepository;

    public OrderRejectionAuditService(
            OrderRepository orderRepository,
            OrderEventRepository orderEventRepository
    ) {
        this.orderRepository = orderRepository;
        this.orderEventRepository = orderEventRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordRejectedOrder(
            UUID accountId,
            String clientOrderId,
            String symbol,
            OrderSide side,
            OrderType type,
            BigDecimal quantity,
            BigDecimal limitPrice,
            BigDecimal referencePrice,
            long sequenceNumber,
            String rejectionCode,
            String rejectionReason
    ) {
        if (orderRepository.findByAccountIdAndClientOrderId(accountId, clientOrderId).isPresent()) {
            return;
        }
        Instant now = Instant.now();
        UUID orderId = UUID.randomUUID();
        OrderEntity rejected = new OrderEntity();
        rejected.setId(orderId);
        rejected.setAccountId(accountId);
        rejected.setClientOrderId(clientOrderId);
        rejected.setSymbol(symbol);
        rejected.setSide(side);
        rejected.setOrderType(type);
        rejected.setStatus(OrderStatus.REJECTED);
        rejected.setQuantity(quantity);
        rejected.setFilledQuantity(BigDecimal.ZERO);
        rejected.setRemainingQuantity(BigDecimal.ZERO);
        rejected.setLimitPrice(limitPrice);
        rejected.setReservedAmount(BigDecimal.ZERO);
        rejected.setReferencePriceAtSubmit(referencePrice);
        rejected.setRejectionCode(rejectionCode);
        rejected.setRejectionReason(rejectionReason);
        rejected.setSequenceNumber(sequenceNumber);
        rejected.setCreatedAt(now);
        rejected.setUpdatedAt(now);
        orderRepository.save(rejected);

        OrderEventEntity event = new OrderEventEntity();
        event.setId(UUID.randomUUID());
        event.setOrderId(orderId);
        event.setEventType("REJECTED");
        event.setPreviousStatus(null);
        event.setNewStatus(OrderStatus.REJECTED.name());
        event.setFilledQuantity(BigDecimal.ZERO);
        event.setRemainingQuantity(BigDecimal.ZERO);
        event.setPrice(limitPrice);
        event.setReason(rejectionReason);
        event.setOccurredAt(now);
        orderEventRepository.save(event);
    }
}
