package com.bantler.domain.repository;

import com.bantler.domain.entity.MarketCandleEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MarketCandleRepository extends JpaRepository<MarketCandleEntity, UUID> {
    List<MarketCandleEntity> findBySymbolIgnoreCaseAndTimeframeOrderByBucketTimeAsc(String symbol, String timeframe);
    Optional<MarketCandleEntity> findBySymbolIgnoreCaseAndTimeframeAndBucketTime(String symbol, String timeframe, Instant bucketTime);
    long countBySymbolIgnoreCase(String symbol);
}
