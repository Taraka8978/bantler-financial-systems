package com.bantler.domain.repository;

import com.bantler.domain.entity.WatchlistItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface WatchlistItemRepository extends JpaRepository<WatchlistItemEntity, UUID> {
    List<WatchlistItemEntity> findByWatchlistIdOrderByAddedAtAsc(UUID watchlistId);
    Optional<WatchlistItemEntity> findByWatchlistIdAndSymbolIgnoreCase(UUID watchlistId, String symbol);
    void deleteByWatchlistIdAndSymbolIgnoreCase(UUID watchlistId, String symbol);
}
