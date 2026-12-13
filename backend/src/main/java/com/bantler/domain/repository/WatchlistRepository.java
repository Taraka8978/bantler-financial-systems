package com.bantler.domain.repository;

import com.bantler.domain.entity.WatchlistEntity;
import com.bantler.domain.entity.WatchlistItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface WatchlistRepository extends JpaRepository<WatchlistEntity, UUID> {
    List<WatchlistEntity> findByUserIdOrderByCreatedAtAsc(UUID userId);
    Optional<WatchlistEntity> findByIdAndUserId(UUID id, UUID userId);
}
