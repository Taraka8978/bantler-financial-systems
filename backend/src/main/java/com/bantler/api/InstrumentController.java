package com.bantler.api;

import com.bantler.core.model.OrderBookSnapshot;
import com.bantler.domain.entity.InstrumentEntity;
import com.bantler.domain.entity.MarketCandleEntity;
import com.bantler.domain.entity.TradeEntity;
import com.bantler.service.MarketDataService;
import com.bantler.service.MarketFlowService;
import com.bantler.service.MarketStreamService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class InstrumentController {

    private final MarketDataService marketDataService;
    private final MarketFlowService marketFlowService;
    private final MarketStreamService marketStreamService;

    public InstrumentController(
            MarketDataService marketDataService,
            MarketFlowService marketFlowService,
            MarketStreamService marketStreamService
    ) {
        this.marketDataService = marketDataService;
        this.marketFlowService = marketFlowService;
        this.marketStreamService = marketStreamService;
    }

    public record InstrumentResponse(
            String symbol,
            String name,
            String assetClass,
            String sector,
            String currency,
            BigDecimal tickSize,
            BigDecimal lotSize,
            int priceScale,
            int quantityScale,
            BigDecimal lastPrice,
            BigDecimal openPrice,
            BigDecimal highPrice,
            BigDecimal lowPrice,
            BigDecimal change,
            BigDecimal changePct,
            BigDecimal volume24h,
            BigDecimal baseSpreadBps,
            boolean active,
            String description,
            boolean simulated,
            Instant updatedAt
    ) {}

    public record CandleResponse(
            long time,
            BigDecimal open,
            BigDecimal high,
            BigDecimal low,
            BigDecimal close,
            BigDecimal volume
    ) {}

    public record PublicTradeResponse(
            UUID tradeId,
            String symbol,
            String takerSide,
            BigDecimal price,
            BigDecimal quantity,
            BigDecimal notional,
            Instant executedAt
    ) {}

    @GetMapping("/instruments")
    public ResponseEntity<List<InstrumentResponse>> listInstruments(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String sector,
            @RequestParam(required = false) String assetClass
    ) {
        List<InstrumentResponse> list = marketDataService.searchInstruments(q, sector, assetClass)
                .stream()
                .map(InstrumentController::toInstrumentResponse)
                .toList();
        return ResponseEntity.ok(list);
    }

    @GetMapping("/instruments/{symbol}")
    public ResponseEntity<InstrumentResponse> getInstrument(@PathVariable String symbol) {
        return ResponseEntity.ok(toInstrumentResponse(marketDataService.getInstrument(symbol)));
    }

    @GetMapping("/market/{symbol}/candles")
    public ResponseEntity<List<CandleResponse>> getCandles(
            @PathVariable String symbol,
            @RequestParam(defaultValue = "1m") String timeframe
    ) {
        List<CandleResponse> candles = marketDataService.getCandles(symbol, timeframe).stream()
                .map(c -> new CandleResponse(
                        c.getBucketTime().getEpochSecond(),
                        c.getOpenPrice(),
                        c.getHighPrice(),
                        c.getLowPrice(),
                        c.getClosePrice(),
                        c.getVolume()
                ))
                .toList();
        return ResponseEntity.ok(candles);
    }

    @GetMapping("/market/{symbol}/orderbook")
    public ResponseEntity<OrderBookSnapshot> getOrderBook(
            @PathVariable String symbol,
            @RequestParam(defaultValue = "10") int depth
    ) {
        return ResponseEntity.ok(marketDataService.getOrderBook(symbol, depth));
    }

    @GetMapping("/market/{symbol}/trades")
    public ResponseEntity<List<PublicTradeResponse>> getRecentTrades(@PathVariable String symbol) {
        List<PublicTradeResponse> trades = marketDataService.getRecentMarketTrades(symbol).stream()
                .map(t -> new PublicTradeResponse(
                        t.getId(),
                        t.getSymbol(),
                        t.getTakerSide().name(),
                        t.getExecutionPrice(),
                        t.getQuantity(),
                        t.getNotional(),
                        t.getExecutedAt()
                ))
                .toList();
        return ResponseEntity.ok(trades);
    }

    @GetMapping("/market/flow")
    public ResponseEntity<MarketFlowService.MarketFlowSnapshot> getMarketFlow() {
        return ResponseEntity.ok(marketFlowService.buildFlowSnapshot());
    }

    @GetMapping(value = "/market/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamMarketUpdates() {
        return marketStreamService.subscribe();
    }

    public static InstrumentResponse toInstrumentResponse(InstrumentEntity inst) {
        BigDecimal change = inst.getLastPrice().subtract(inst.getOpenPrice());
        BigDecimal changePct = inst.getOpenPrice().compareTo(BigDecimal.ZERO) > 0
                ? change.multiply(BigDecimal.valueOf(100)).divide(inst.getOpenPrice(), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        return new InstrumentResponse(
                inst.getSymbol(),
                inst.getName(),
                inst.getAssetClass(),
                inst.getSector(),
                inst.getCurrency(),
                inst.getTickSize(),
                inst.getLotSize(),
                inst.getPriceScale(),
                inst.getQuantityScale(),
                inst.getLastPrice(),
                inst.getOpenPrice(),
                inst.getHighPrice(),
                inst.getLowPrice(),
                change,
                changePct,
                inst.getVolume24h(),
                inst.getBaseSpreadBps(),
                inst.isActive(),
                inst.getDescription(),
                true,
                inst.getUpdatedAt()
        );
    }
}
