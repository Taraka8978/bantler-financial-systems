package com.bantler.domain.repository;

import com.bantler.domain.entity.AccountLedgerEntryEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface AccountLedgerEntryRepository extends JpaRepository<AccountLedgerEntryEntity, UUID> {
    Page<AccountLedgerEntryEntity> findByAccountIdOrderByCreatedAtDesc(UUID accountId, Pageable pageable);
}
