package com.bantler.domain.entity;

import com.bantler.core.model.InstrumentSpec;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "instruments")
public class InstrumentEntity {

    @Id
    private UUID id;

    @Column(nullable = false, unique = true, length = 24)
    private String symbol;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(name = "asset_class", nullable = false, length = 40)
    private String assetClass;

    @Column(nullable = false, length = 64)
    private String sector;

    @Column(nullable = false, length = 10)
    private String currency;

    @Column(name = "tick_size", nullable = false, precision = 19, scale = 8)
    private BigDecimal tickSize;

    @Column(name = "lot_size", nullable = false, precision = 19, scale = 8)
    private BigDecimal lotSize;

    @Column(name = "price_scale", nullable = false)
    private int priceScale;

    @Column(name = "quantity_scale", nullable = false)
    private int quantityScale;

    @Column(name = "reference_price", nullable = false, precision = 19, scale = 8)
    private BigDecimal referencePrice;

    @Column(name = "last_price", nullable = false, precision = 19, scale = 8)
    private BigDecimal lastPrice;

    @Column(name = "open_price", nullable = false, precision = 19, scale = 8)
    private BigDecimal openPrice;

    @Column(name = "high_price", nullable = false, precision = 19, scale = 8)
    private BigDecimal highPrice;

    @Column(name = "low_price", nullable = false, precision = 19, scale = 8)
    private BigDecimal lowPrice;

    @Column(name = "volume_24h", nullable = false, precision = 19, scale = 4)
    private BigDecimal volume24h;

    @Column(name = "base_volatility", nullable = false, precision = 10, scale = 6)
    private BigDecimal baseVolatility;

    @Column(name = "base_spread_bps", nullable = false, precision = 10, scale = 4)
    private BigDecimal baseSpreadBps;

    @Column(nullable = false)
    private boolean active;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public InstrumentSpec toSpec() {
        return new InstrumentSpec(symbol, tickSize, lotSize, priceScale, quantityScale, active);
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getSymbol() { return symbol; }
    public void setSymbol(String symbol) { this.symbol = symbol; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getAssetClass() { return assetClass; }
    public void setAssetClass(String assetClass) { this.assetClass = assetClass; }
    public String getSector() { return sector; }
    public void setSector(String sector) { this.sector = sector; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public BigDecimal getTickSize() { return tickSize; }
    public void setTickSize(BigDecimal tickSize) { this.tickSize = tickSize; }
    public BigDecimal getLotSize() { return lotSize; }
    public void setLotSize(BigDecimal lotSize) { this.lotSize = lotSize; }
    public int getPriceScale() { return priceScale; }
    public void setPriceScale(int priceScale) { this.priceScale = priceScale; }
    public int getQuantityScale() { return quantityScale; }
    public void setQuantityScale(int quantityScale) { this.quantityScale = quantityScale; }
    public BigDecimal getReferencePrice() { return referencePrice; }
    public void setReferencePrice(BigDecimal referencePrice) { this.referencePrice = referencePrice; }
    public BigDecimal getLastPrice() { return lastPrice; }
    public void setLastPrice(BigDecimal lastPrice) { this.lastPrice = lastPrice; }
    public BigDecimal getOpenPrice() { return openPrice; }
    public void setOpenPrice(BigDecimal openPrice) { this.openPrice = openPrice; }
    public BigDecimal getHighPrice() { return highPrice; }
    public void setHighPrice(BigDecimal highPrice) { this.highPrice = highPrice; }
    public BigDecimal getLowPrice() { return lowPrice; }
    public void setLowPrice(BigDecimal lowPrice) { this.lowPrice = lowPrice; }
    public BigDecimal getVolume24h() { return volume24h; }
    public void setVolume24h(BigDecimal volume24h) { this.volume24h = volume24h; }
    public BigDecimal getBaseVolatility() { return baseVolatility; }
    public void setBaseVolatility(BigDecimal baseVolatility) { this.baseVolatility = baseVolatility; }
    public BigDecimal getBaseSpreadBps() { return baseSpreadBps; }
    public void setBaseSpreadBps(BigDecimal baseSpreadBps) { this.baseSpreadBps = baseSpreadBps; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
