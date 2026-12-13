package com.bantler.api;

import com.bantler.core.model.OrderSide;
import com.bantler.core.model.OrderStatus;
import com.bantler.core.model.OrderType;
import com.bantler.domain.entity.OrderEntity;
import com.bantler.domain.entity.OrderEventEntity;
import com.bantler.domain.entity.TradeEntity;
import com.bantler.security.AuthenticatedUser;
import com.bantler.service.AuthService;
import com.bantler.service.OrderService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class OrderController {

    private final OrderService orderService;
    private final AuthService authService;

    public OrderController(OrderService orderService, AuthService authService) {
        this.orderService = orderService;
        this.authService = authService;
    }

    public record SubmitOrderRequest(
            @NotBlank @Size(max = 100) String clientOrderId,
            @NotBlank @Size(max = 24) String symbol,
            @NotNull OrderSide side,
            @NotNull OrderType type,
            @NotNull @DecimalMin(value = "0.00000001") BigDecimal quantity,
            BigDecimal limitPrice
    ) {}

    public record OrderEventResponse(
            UUID id,
            String eventType,
            String previousStatus,
            String newStatus,
            BigDecimal filledQuantity,
            BigDecimal remainingQuantity,
            BigDecimal price,
            String reason,
            Instant occurredAt
    ) {}

    public record OrderResponse(
            UUID id,
            String clientOrderId,
            String symbol,
            OrderSide side,
            OrderType orderType,
            OrderStatus status,
            BigDecimal quantity,
            BigDecimal filledQuantity,
            BigDecimal remainingQuantity,
            BigDecimal limitPrice,
            BigDecimal averageFillPrice,
            BigDecimal reservedAmount,
            BigDecimal referencePriceAtSubmit,
            String rejectionCode,
            String rejectionReason,
            Instant createdAt,
            Instant updatedAt,
            List<OrderEventResponse> events
    ) {}

    public record UserTradeResponse(
            UUID id,
            String symbol,
            String accountSide,
            UUID orderId,
            BigDecimal executionPrice,
            BigDecimal quantity,
            BigDecimal notional,
            Instant executedAt
    ) {}

    @PostMapping("/orders")
    public ResponseEntity<OrderResponse> submitOrder(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody SubmitOrderRequest request,
            HttpServletRequest httpRequest
    ) {
        OrderService.OrderDetailResult result = orderService.submitOrder(new OrderService.SubmitOrderCommand(
                user.userId(),
                request.clientOrderId(),
                request.symbol(),
                request.side(),
                request.type(),
                request.quantity(),
                request.limitPrice(),
                httpRequest.getRemoteAddr()
        ));
        return ResponseEntity.status(HttpStatus.CREATED).body(toOrderResponse(result.order(), result.events()));
    }

    @GetMapping("/orders")
    public ResponseEntity<Page<OrderResponse>> listOrders(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(required = false) String symbol,
            @RequestParam(required = false) OrderStatus status,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size
    ) {
        int boundedSize = Math.max(1, Math.min(size, 100));
        Page<OrderResponse> result = orderService
                .listAccountOrders(user.userId(), symbol, status, from, to, PageRequest.of(Math.max(0, page), boundedSize))
                .map(o -> toOrderResponse(o, List.of()));
        return ResponseEntity.ok(result);
    }

    @GetMapping("/orders/{orderId}")
    public ResponseEntity<OrderResponse> getOrder(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID orderId
    ) {
        OrderService.OrderDetailResult detail = orderService.getAccountOrder(user.userId(), orderId);
        return ResponseEntity.ok(toOrderResponse(detail.order(), detail.events()));
    }

    @PostMapping("/orders/{orderId}/cancel")
    public ResponseEntity<OrderResponse> cancelOrder(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID orderId,
            HttpServletRequest httpRequest
    ) {
        OrderService.OrderDetailResult detail = orderService.cancelOrder(user.userId(), orderId, httpRequest.getRemoteAddr());
        return ResponseEntity.ok(toOrderResponse(detail.order(), detail.events()));
    }

    @GetMapping("/trades")
    public ResponseEntity<Page<UserTradeResponse>> listTrades(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(required = false) String symbol,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "25") int size
    ) {
        int boundedSize = Math.max(1, Math.min(size, 100));
        UUID accountId = authService.getAccountByUserId(user.userId()).getId();
        Page<UserTradeResponse> result = orderService
                .listAccountTrades(user.userId(), symbol, from, to, PageRequest.of(Math.max(0, page), boundedSize))
                .map(t -> toUserTradeResponse(t, accountId));
        return ResponseEntity.ok(result);
    }

    private static OrderResponse toOrderResponse(OrderEntity o, List<OrderEventEntity> events) {
        List<OrderEventResponse> evs = events.stream()
                .map(e -> new OrderEventResponse(
                        e.getId(), e.getEventType(), e.getPreviousStatus(), e.getNewStatus(),
                        e.getFilledQuantity(), e.getRemainingQuantity(), e.getPrice(), e.getReason(), e.getOccurredAt()
                ))
                .toList();
        return new OrderResponse(
                o.getId(), o.getClientOrderId(), o.getSymbol(), o.getSide(), o.getOrderType(),
                o.getStatus(), o.getQuantity(), o.getFilledQuantity(), o.getRemainingQuantity(),
                o.getLimitPrice(), o.getAverageFillPrice(), o.getReservedAmount(),
                o.getReferencePriceAtSubmit(), o.getRejectionCode(), o.getRejectionReason(),
                o.getCreatedAt(), o.getUpdatedAt(), evs
        );
    }

    private static UserTradeResponse toUserTradeResponse(TradeEntity t, UUID accountId) {
        boolean isBuyer = t.getBuyerAccountId().equals(accountId);
        return new UserTradeResponse(
                t.getId(),
                t.getSymbol(),
                isBuyer ? "BUY" : "SELL",
                isBuyer ? t.getBuyOrderId() : t.getSellOrderId(),
                t.getExecutionPrice(),
                t.getQuantity(),
                t.getNotional(),
                t.getExecutedAt()
        );
    }
}
