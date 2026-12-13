package com.bantler.domain.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "market_candles")
public class MarketCandleEntity {

    @Id
    private UUID id;

    @Column(nullable = false, length = 24)
    private String symbol;

    @Column(nullable = false, length = 10)
    private String timeframe;

    @Column(name = "bucket_time", nullable = false)
    private Instant bucketTime;

    @Column(name = "open_price", nullable = false, precision = 19, scale = 8)
    private BigDecimal openPrice;

    @Column(name = "high_price", nullable = false, precision = 19, scale = 8)
    private BigDecimal highPrice;

    @Column(name = "low_price", nullable = false, precision = 19, scale = 8)
    private BigDecimal lowPrice;

    @Column(name = "close_price", nullable = false, precision = 19, scale = 8)
    private BigDecimal closePrice;

    @Column(nullable = false, precision = 19, scale = 4)
    private BigDecimal volume;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public String getSymbol() { return symbol; }
    public void setSymbol(String symbol) { this.symbol = symbol; }
    public String getTimeframe() { return timeframe; }
    public void setTimeframe(String timeframe) { this.timeframe = timeframe; }
    public Instant getBucketTime() { return bucketTime; }
    public void setBucketTime(Instant bucketTime) { this.bucketTime = bucketTime; }
    public BigDecimal getOpenPrice() { return openPrice; }
    public void setOpenPrice(BigDecimal openPrice) { this.openPrice = openPrice; }
    public BigDecimal getHighPrice() { return highPrice; }
    public void setHighPrice(BigDecimal highPrice) { this.highPrice = highPrice; }
    public BigDecimal getLowPrice() { return lowPrice; }
    public void setLowPrice(BigDecimal lowPrice) { this.lowPrice = lowPrice; }
    public BigDecimal getClosePrice() { return closePrice; }
    public void setClosePrice(BigDecimal closePrice) { this.closePrice = closePrice; }
    public BigDecimal getVolume() { return volume; }
    public void setVolume(BigDecimal volume) { this.volume = volume; }
}
