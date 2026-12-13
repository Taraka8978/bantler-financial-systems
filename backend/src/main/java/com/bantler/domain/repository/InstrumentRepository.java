package com.bantler.domain.repository;

import com.bantler.domain.entity.InstrumentEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InstrumentRepository extends JpaRepository<InstrumentEntity, UUID> {
    Optional<InstrumentEntity> findBySymbolIgnoreCase(String symbol);

    List<InstrumentEntity> findAllByOrderBySymbolAsc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT i FROM InstrumentEntity i WHERE UPPER(i.symbol) = UPPER(:symbol)")
    Optional<InstrumentEntity> findBySymbolForUpdate(@Param("symbol") String symbol);
}
