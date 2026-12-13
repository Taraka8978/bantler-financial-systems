package com.bantler.service;

import com.bantler.api.error.BantlerException;
import com.bantler.core.model.OrderBookSnapshot;
import com.bantler.domain.entity.InstrumentEntity;
import com.bantler.domain.entity.MarketCandleEntity;
import com.bantler.domain.entity.TradeEntity;
import com.bantler.domain.repository.InstrumentRepository;
import com.bantler.domain.repository.MarketCandleRepository;
import com.bantler.domain.repository.TradeRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class MarketDataService {

    private static final Set<String> ALLOWED_TIMEFRAMES = Set.of("1m", "5m", "1h", "1d");

    private final InstrumentRepository instrumentRepository;
    private final MarketCandleRepository candleRepository;
    private final TradeRepository tradeRepository;
    private final MatchingEngineRegistry engineRegistry;

    public MarketDataService(
            InstrumentRepository instrumentRepository,
            MarketCandleRepository candleRepository,
            TradeRepository tradeRepository,
            MatchingEngineRegistry engineRegistry
    ) {
        this.instrumentRepository = instrumentRepository;
        this.candleRepository = candleRepository;
        this.tradeRepository = tradeRepository;
        this.engineRegistry = engineRegistry;
    }

    @Transactional(readOnly = true)
    public List<InstrumentEntity> searchInstruments(String query, String sector, String assetClass) {
        String q = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        String sec = sector == null ? "" : sector.trim().toLowerCase(Locale.ROOT);
        String ac = assetClass == null ? "" : assetClass.trim().toLowerCase(Locale.ROOT);

        return instrumentRepository.findAllByOrderBySymbolAsc().stream()
                .filter(i -> q.isEmpty()
                        || i.getSymbol().toLowerCase(Locale.ROOT).contains(q)
                        || i.getName().toLowerCase(Locale.ROOT).contains(q)
                        || i.getSector().toLowerCase(Locale.ROOT).contains(q))
                .filter(i -> sec.isEmpty() || "all".equals(sec) || i.getSector().toLowerCase(Locale.ROOT).equals(sec))
                .filter(i -> ac.isEmpty() || "all".equals(ac) || i.getAssetClass().toLowerCase(Locale.ROOT).equals(ac))
                .toList();
    }

    @Transactional(readOnly = true)
    public InstrumentEntity getInstrument(String symbol) {
        return instrumentRepository.findBySymbolIgnoreCase(symbol.trim())
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "UNKNOWN_INSTRUMENT",
                        "Instrument not found: " + symbol));
    }

    @Transactional(readOnly = true)
    public List<MarketCandleEntity> getCandles(String symbol, String timeframe) {
        InstrumentEntity inst = getInstrument(symbol);
        String tf = timeframe == null ? "1m" : timeframe.trim().toLowerCase(Locale.ROOT);
        if (!ALLOWED_TIMEFRAMES.contains(tf)) {
            throw new BantlerException(HttpStatus.BAD_REQUEST, "INVALID_TIMEFRAME",
                    "Supported timeframes: 1m, 5m, 1h, 1d");
        }
        return candleRepository.findBySymbolIgnoreCaseAndTimeframeOrderByBucketTimeAsc(inst.getSymbol(), tf);
    }

    @Transactional(readOnly = true)
    public OrderBookSnapshot getOrderBook(String symbol, int depth) {
        InstrumentEntity inst = getInstrument(symbol);
        int boundedDepth = Math.max(1, Math.min(depth, 25));
        return engineRegistry.getEngine().snapshot(inst.getSymbol(), boundedDepth, Instant.now());
    }

    @Transactional(readOnly = true)
    public List<TradeEntity> getRecentMarketTrades(String symbol) {
        InstrumentEntity inst = getInstrument(symbol);
        return tradeRepository.findTop50BySymbolIgnoreCaseOrderByExecutedAtDesc(inst.getSymbol());
    }
}
