package com.bantler.domain.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "account_ledger_entries")
public class AccountLedgerEntryEntity {

    @Id
    private UUID id;

    @Column(name = "account_id", nullable = false)
    private UUID accountId;

    @Column(name = "entry_type", nullable = false, length = 32)
    private String entryType;

    @Column(name = "cash_delta", nullable = false, precision = 19, scale = 4)
    private BigDecimal cashDelta;

    @Column(name = "reserved_delta", nullable = false, precision = 19, scale = 4)
    private BigDecimal reservedDelta;

    @Column(name = "balance_after", nullable = false, precision = 19, scale = 4)
    private BigDecimal balanceAfter;

    @Column(name = "reserved_after", nullable = false, precision = 19, scale = 4)
    private BigDecimal reservedAfter;

    @Column(name = "reference_id", length = 100)
    private String referenceId;

    @Column(nullable = false, length = 300)
    private String description;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }
    public UUID getAccountId() { return accountId; }
    public void setAccountId(UUID accountId) { this.accountId = accountId; }
    public String getEntryType() { return entryType; }
    public void setEntryType(String entryType) { this.entryType = entryType; }
    public BigDecimal getCashDelta() { return cashDelta; }
    public void setCashDelta(BigDecimal cashDelta) { this.cashDelta = cashDelta; }
    public BigDecimal getReservedDelta() { return reservedDelta; }
    public void setReservedDelta(BigDecimal reservedDelta) { this.reservedDelta = reservedDelta; }
    public BigDecimal getBalanceAfter() { return balanceAfter; }
    public void setBalanceAfter(BigDecimal balanceAfter) { this.balanceAfter = balanceAfter; }
    public BigDecimal getReservedAfter() { return reservedAfter; }
    public void setReservedAfter(BigDecimal reservedAfter) { this.reservedAfter = reservedAfter; }
    public String getReferenceId() { return referenceId; }
    public void setReferenceId(String referenceId) { this.referenceId = referenceId; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
