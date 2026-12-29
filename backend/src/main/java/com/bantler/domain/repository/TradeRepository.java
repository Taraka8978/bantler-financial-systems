package com.bantler.domain.repository;

import com.bantler.domain.entity.TradeEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.UUID;

public interface TradeRepository extends JpaRepository<TradeEntity, UUID>, JpaSpecificationExecutor<TradeEntity> {
    List<TradeEntity> findTop50BySymbolIgnoreCaseOrderByExecutedAtDesc(String symbol);
    List<TradeEntity> findTop30ByOrderByExecutedAtDesc();
}
