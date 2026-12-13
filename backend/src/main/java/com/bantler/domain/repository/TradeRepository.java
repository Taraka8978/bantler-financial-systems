package com.bantler.domain.repository;

import com.bantler.domain.entity.TradeEntity;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface TradeRepository extends JpaRepository<TradeEntity, UUID> {
    List<TradeEntity> findTop50BySymbolIgnoreCaseOrderByExecutedAtDesc(String symbol);

    @Query("""
        SELECT t FROM TradeEntity t
        WHERE (t.buyerAccountId = :accountId OR t.sellerAccountId = :accountId)
          AND (:symbol IS NULL OR UPPER(t.symbol) = UPPER(:symbol))
          AND (:fromTime IS NULL OR t.executedAt >= :fromTime)
          AND (:toTime IS NULL OR t.executedAt <= :toTime)
        ORDER BY t.executedAt DESC
    """)
    Page<TradeEntity> searchAccountTrades(
            @Param("accountId") UUID accountId,
            @Param("symbol") String symbol,
            @Param("fromTime") Instant fromTime,
            @Param("toTime") Instant toTime,
            Pageable pageable
    );
}
