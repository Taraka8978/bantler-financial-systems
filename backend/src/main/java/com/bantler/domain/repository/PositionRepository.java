package com.bantler.domain.repository;

import com.bantler.domain.entity.PositionEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PositionRepository extends JpaRepository<PositionEntity, UUID> {
    List<PositionEntity> findByAccountIdOrderBySymbolAsc(UUID accountId);

    Optional<PositionEntity> findByAccountIdAndSymbolIgnoreCase(UUID accountId, String symbol);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM PositionEntity p WHERE p.accountId = :accountId AND UPPER(p.symbol) = UPPER(:symbol)")
    Optional<PositionEntity> findByAccountIdAndSymbolForUpdate(@Param("accountId") UUID accountId, @Param("symbol") String symbol);
}
