package com.bantler.domain.entity;

import com.bantler.core.model.OrderSide;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "trades")
public class TradeEntity {

    @Id
    private UUID id;

    @Column(nullable = false, length = 24)
    private String symbol;

    @Column(name = "buy_order_id", nullable = false)
    private UUID buyOrderId;

    @Column(name = "sell_order_id", nullable = false)
    private UUID sellOrderId;

    @Column(name = "buyer_account_id", nullable = false)
    private UUID buyerAccountId;

    @Column(name = "seller_account_id", nullable = false)
    private UUID sellerAccountId;

    @Column(name = "maker_order_id", nullable = false)
    private UUID makerOrderId;

    @Column(name = "taker_order_id", nullable = false)
    private UUID takerOrderId;

    @Enumerated(EnumType.STRING)
    @Column(name = "taker_side", nullable = false, length = 10)
    private OrderSide takerSide;

    @Column(name = "execution_price", nullable = false, precision = 19, scale = 8)
    private BigDecimal executionPrice;

    @Column(nullable = false, precision = 19, scale = 8)
    private BigDecimal quantity;

    @Column(nullable = false, precision = 19, scale = 4)
    private BigDecimal notional;

    @Column(name = "executed_at", nullable = false)
    private Instant executedAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getSymbol() { return symbol; }
    public void setSymbol(String symbol) { this.symbol = symbol; }
    public UUID getBuyOrderId() { return buyOrderId; }
    public void setBuyOrderId(UUID buyOrderId) { this.buyOrderId = buyOrderId; }
    public UUID getSellOrderId() { return sellOrderId; }
    public void setSellOrderId(UUID sellOrderId) { this.sellOrderId = sellOrderId; }
    public UUID getBuyerAccountId() { return buyerAccountId; }
    public void setBuyerAccountId(UUID buyerAccountId) { this.buyerAccountId = buyerAccountId; }
    public UUID getSellerAccountId() { return sellerAccountId; }
    public void setSellerAccountId(UUID sellerAccountId) { this.sellerAccountId = sellerAccountId; }
    public UUID getMakerOrderId() { return makerOrderId; }
    public void setMakerOrderId(UUID makerOrderId) { this.makerOrderId = makerOrderId; }
    public UUID getTakerOrderId() { return takerOrderId; }
    public void setTakerOrderId(UUID takerOrderId) { this.takerOrderId = takerOrderId; }
    public OrderSide getTakerSide() { return takerSide; }
    public void setTakerSide(OrderSide takerSide) { this.takerSide = takerSide; }
    public BigDecimal getExecutionPrice() { return executionPrice; }
    public void setExecutionPrice(BigDecimal executionPrice) { this.executionPrice = executionPrice; }
    public BigDecimal getQuantity() { return quantity; }
    public void setQuantity(BigDecimal quantity) { this.quantity = quantity; }
    public BigDecimal getNotional() { return notional; }
    public void setNotional(BigDecimal notional) { this.notional = notional; }
    public Instant getExecutedAt() { return executedAt; }
    public void setExecutedAt(Instant executedAt) { this.executedAt = executedAt; }
}
