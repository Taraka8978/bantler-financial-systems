package com.bantler.domain.repository;

import com.bantler.domain.entity.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PortfolioSnapshotRepository extends JpaRepository<PortfolioSnapshotEntity, UUID> {
    List<PortfolioSnapshotEntity> findTop100ByAccountIdOrderByCapturedAtAsc(UUID accountId);
}
