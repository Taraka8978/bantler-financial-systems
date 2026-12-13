package com.bantler.service;

import com.bantler.api.error.BantlerException;
import com.bantler.domain.entity.InstrumentEntity;
import com.bantler.domain.entity.WatchlistEntity;
import com.bantler.domain.entity.WatchlistItemEntity;
import com.bantler.domain.repository.InstrumentRepository;
import com.bantler.domain.repository.WatchlistItemRepository;
import com.bantler.domain.repository.WatchlistRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
public class WatchlistService {

    private final WatchlistRepository watchlistRepository;
    private final WatchlistItemRepository itemRepository;
    private final InstrumentRepository instrumentRepository;

    public WatchlistService(
            WatchlistRepository watchlistRepository,
            WatchlistItemRepository itemRepository,
            InstrumentRepository instrumentRepository
    ) {
        this.watchlistRepository = watchlistRepository;
        this.itemRepository = itemRepository;
        this.instrumentRepository = instrumentRepository;
    }

    public record WatchlistView(
            UUID id,
            String name,
            boolean isDefault,
            List<InstrumentEntity> instruments
    ) {}

    @Transactional(readOnly = true)
    public List<WatchlistView> getUserWatchlists(UUID userId) {
        List<WatchlistEntity> lists = watchlistRepository.findByUserIdOrderByCreatedAtAsc(userId);
        List<WatchlistView> views = new ArrayList<>();
        for (WatchlistEntity wl : lists) {
            List<WatchlistItemEntity> items = itemRepository.findByWatchlistIdOrderByAddedAtAsc(wl.getId());
            List<InstrumentEntity> instruments = new ArrayList<>();
            for (WatchlistItemEntity item : items) {
                instrumentRepository.findBySymbolIgnoreCase(item.getSymbol()).ifPresent(instruments::add);
            }
            views.add(new WatchlistView(wl.getId(), wl.getName(), wl.isDefault(), instruments));
        }
        return views;
    }

    @Transactional
    public WatchlistView createWatchlist(UUID userId, String name) {
        WatchlistEntity wl = new WatchlistEntity();
        wl.setId(UUID.randomUUID());
        wl.setUserId(userId);
        wl.setName(name.trim());
        wl.setDefault(false);
        wl.setCreatedAt(Instant.now());
        watchlistRepository.save(wl);
        return new WatchlistView(wl.getId(), wl.getName(), wl.isDefault(), List.of());
    }

    @Transactional
    public WatchlistView addSymbol(UUID userId, UUID watchlistId, String rawSymbol) {
        WatchlistEntity wl = watchlistRepository.findByIdAndUserId(watchlistId, userId)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "WATCHLIST_NOT_FOUND",
                        "Watchlist not found."));
        String symbol = rawSymbol.trim().toUpperCase(Locale.ROOT);
        InstrumentEntity inst = instrumentRepository.findBySymbolIgnoreCase(symbol)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "UNKNOWN_INSTRUMENT",
                        "Unknown instrument symbol: " + symbol));

        if (itemRepository.findByWatchlistIdAndSymbolIgnoreCase(wl.getId(), inst.getSymbol()).isEmpty()) {
            WatchlistItemEntity item = new WatchlistItemEntity();
            item.setId(UUID.randomUUID());
            item.setWatchlistId(wl.getId());
            item.setSymbol(inst.getSymbol());
            item.setAddedAt(Instant.now());
            itemRepository.save(item);
        }
        return getWatchlistView(wl);
    }

    @Transactional
    public WatchlistView removeSymbol(UUID userId, UUID watchlistId, String rawSymbol) {
        WatchlistEntity wl = watchlistRepository.findByIdAndUserId(watchlistId, userId)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "WATCHLIST_NOT_FOUND",
                        "Watchlist not found."));
        String symbol = rawSymbol.trim().toUpperCase(Locale.ROOT);
        itemRepository.deleteByWatchlistIdAndSymbolIgnoreCase(wl.getId(), symbol);
        return getWatchlistView(wl);
    }

    private WatchlistView getWatchlistView(WatchlistEntity wl) {
        List<WatchlistItemEntity> items = itemRepository.findByWatchlistIdOrderByAddedAtAsc(wl.getId());
        List<InstrumentEntity> instruments = new ArrayList<>();
        for (WatchlistItemEntity item : items) {
            instrumentRepository.findBySymbolIgnoreCase(item.getSymbol()).ifPresent(instruments::add);
        }
        return new WatchlistView(wl.getId(), wl.getName(), wl.isDefault(), instruments);
    }
}
