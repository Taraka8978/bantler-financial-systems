package com.bantler.domain.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "simulator_state")
public class SimulatorStateEntity {

    @Id
    @Column(length = 32)
    private String id;

    @Column(nullable = false, length = 24)
    private String status;

    @Column(nullable = false)
    private long seed;

    @Column(name = "tick_count", nullable = false)
    private long tickCount;

    @Column(name = "tick_interval_ms", nullable = false)
    private int tickIntervalMs;

    @Column(name = "volatility_multiplier", nullable = false, precision = 8, scale = 4)
    private BigDecimal volatilityMultiplier;

    @Column(name = "last_tick_at")
    private Instant lastTickAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public long getSeed() { return seed; }
    public void setSeed(long seed) { this.seed = seed; }
    public long getTickCount() { return tickCount; }
    public void setTickCount(long tickCount) { this.tickCount = tickCount; }
    public int getTickIntervalMs() { return tickIntervalMs; }
    public void setTickIntervalMs(int tickIntervalMs) { this.tickIntervalMs = tickIntervalMs; }
    public BigDecimal getVolatilityMultiplier() { return volatilityMultiplier; }
    public void setVolatilityMultiplier(BigDecimal volatilityMultiplier) { this.volatilityMultiplier = volatilityMultiplier; }
    public Instant getLastTickAt() { return lastTickAt; }
    public void setLastTickAt(Instant lastTickAt) { this.lastTickAt = lastTickAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
