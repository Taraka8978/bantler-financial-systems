package com.bantler.service;

import com.bantler.core.model.OrderBookLevel;
import com.bantler.core.model.OrderBookSnapshot;
import com.bantler.core.model.OrderSide;
import com.bantler.domain.entity.InstrumentEntity;
import com.bantler.domain.entity.MarketCandleEntity;
import com.bantler.domain.entity.SimulatorStateEntity;
import com.bantler.domain.entity.TradeEntity;
import com.bantler.domain.repository.InstrumentRepository;
import com.bantler.domain.repository.MarketCandleRepository;
import com.bantler.domain.repository.SimulatorStateRepository;
import com.bantler.domain.repository.TradeRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;

/**
 * Computes real-time Phoenix-style market screener analytics: live Bantler Core order-book depth
 * imbalance, Money Flow Index (MFI-14), candle capital flow, RVOL, sector flow rollups, and
 * recent matching-engine executions.
 */
@Service
public class MarketFlowService {

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final BigDecimal THREE = BigDecimal.valueOf(3);
    private static final BigDecimal TEN_THOUSAND = BigDecimal.valueOf(10_000);

    private final InstrumentRepository instrumentRepository;
    private final MarketCandleRepository candleRepository;
    private final TradeRepository tradeRepository;
    private final SimulatorStateRepository simulatorStateRepository;
    private final MatchingEngineRegistry engineRegistry;

    public MarketFlowService(
            InstrumentRepository instrumentRepository,
            MarketCandleRepository candleRepository,
            TradeRepository tradeRepository,
            SimulatorStateRepository simulatorStateRepository,
            MatchingEngineRegistry engineRegistry
    ) {
        this.instrumentRepository = instrumentRepository;
        this.candleRepository = candleRepository;
        this.tradeRepository = tradeRepository;
        this.simulatorStateRepository = simulatorStateRepository;
        this.engineRegistry = engineRegistry;
    }

    public record InstrumentFlowRow(
            String symbol,
            String name,
            String sector,
            String assetClass,
            int priceScale,
            int quantityScale,
            BigDecimal lastPrice,
            BigDecimal change,
            BigDecimal changePct,
            BigDecimal volume24h,
            BigDecimal bestBid,
            BigDecimal bestAsk,
            BigDecimal spreadBps,
            BigDecimal bidDepthQty,
            BigDecimal askDepthQty,
            BigDecimal bidDepthNotional,
            BigDecimal askDepthNotional,
            BigDecimal bookImbalancePct,
            int restingOrderCount,
            BigDecimal moneyFlowIndex,
            BigDecimal netMoneyFlowNotional,
            BigDecimal rvol,
            BigDecimal takerBuyNotional,
            BigDecimal takerSellNotional,
            BigDecimal netTradeFlowNotional,
            int recentTradeCount,
            String flowSignal,
            BigDecimal flowScore
    ) {}

    public record SectorFlowSummary(
            String sector,
            int instrumentCount,
            BigDecimal avgChangePct,
            BigDecimal netMoneyFlowNotional,
            BigDecimal avgBookImbalancePct,
            BigDecimal totalVolume24h,
            String leaderSymbol,
            String dominantSignal
    ) {}

    public record GlobalExecutionItem(
            UUID tradeId,
            String symbol,
            String takerSide,
            BigDecimal price,
            BigDecimal quantity,
            BigDecimal notional,
            Instant executedAt
    ) {}

    public record MarketFlowSnapshot(
            Instant generatedAt,
            String simulatorStatus,
            long tickCount,
            BigDecimal netMarketFlowNotional,
            BigDecimal totalBidNotional,
            BigDecimal totalAskNotional,
            List<SectorFlowSummary> sectors,
            List<InstrumentFlowRow> instruments,
            List<GlobalExecutionItem> recentExecutions
    ) {}

    @Transactional(readOnly = true)
    public MarketFlowSnapshot buildFlowSnapshot() {
        Instant now = Instant.now();
        List<InstrumentEntity> allInstruments = instrumentRepository.findAllByOrderBySymbolAsc();
        SimulatorStateEntity simState = simulatorStateRepository.findById("PRIMARY").orElse(null);

        List<TradeEntity> globalTrades = tradeRepository.findTop30ByOrderByExecutedAtDesc();
        Map<String, List<TradeEntity>> tradesBySymbol = new HashMap<>();
        for (TradeEntity trade : globalTrades) {
            tradesBySymbol.computeIfAbsent(trade.getSymbol(), k -> new ArrayList<>()).add(trade);
        }

        List<InstrumentFlowRow> rows = new ArrayList<>();
        BigDecimal totalMarketFlow = BigDecimal.ZERO;
        BigDecimal totalBidNotional = BigDecimal.ZERO;
        BigDecimal totalAskNotional = BigDecimal.ZERO;

        for (InstrumentEntity inst : allInstruments) {
            InstrumentFlowRow row = buildInstrumentRow(inst, tradesBySymbol.getOrDefault(inst.getSymbol(), List.of()), now);
            rows.add(row);
            totalMarketFlow = totalMarketFlow.add(row.netMoneyFlowNotional());
            totalBidNotional = totalBidNotional.add(row.bidDepthNotional());
            totalAskNotional = totalAskNotional.add(row.askDepthNotional());
        }

        List<SectorFlowSummary> sectors = aggregateSectors(rows);
        List<GlobalExecutionItem> recentExecutions = globalTrades.stream()
                .limit(25)
                .map(t -> new GlobalExecutionItem(
                        t.getId(),
                        t.getSymbol(),
                        t.getTakerSide().name(),
                        t.getExecutionPrice(),
                        t.getQuantity(),
                        t.getNotional(),
                        t.getExecutedAt()
                ))
                .toList();

        return new MarketFlowSnapshot(
                now,
                simState != null ? simState.getStatus() : "STOPPED",
                simState != null ? simState.getTickCount() : 0L,
                totalMarketFlow.setScale(2, RoundingMode.HALF_UP),
                totalBidNotional.setScale(2, RoundingMode.HALF_UP),
                totalAskNotional.setScale(2, RoundingMode.HALF_UP),
                sectors,
                rows,
                recentExecutions
        );
    }

    private InstrumentFlowRow buildInstrumentRow(
            InstrumentEntity inst,
            List<TradeEntity> recentSymbolTrades,
            Instant now
    ) {
        BigDecimal change = inst.getLastPrice().subtract(inst.getOpenPrice());
        BigDecimal changePct = inst.getOpenPrice().compareTo(BigDecimal.ZERO) > 0
                ? change.multiply(HUNDRED).divide(inst.getOpenPrice(), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        OrderBookSnapshot book = engineRegistry.getEngine().snapshot(inst.getSymbol(), 15, now);

        BigDecimal bidQty = BigDecimal.ZERO;
        BigDecimal bidNotional = BigDecimal.ZERO;
        int restingCount = 0;
        for (OrderBookLevel lvl : book.bids()) {
            bidQty = bidQty.add(lvl.totalQuantity());
            bidNotional = bidNotional.add(lvl.price().multiply(lvl.totalQuantity()));
            restingCount += lvl.orderCount();
        }

        BigDecimal askQty = BigDecimal.ZERO;
        BigDecimal askNotional = BigDecimal.ZERO;
        for (OrderBookLevel lvl : book.asks()) {
            askQty = askQty.add(lvl.totalQuantity());
            askNotional = askNotional.add(lvl.price().multiply(lvl.totalQuantity()));
            restingCount += lvl.orderCount();
        }

        BigDecimal totalBookNotional = bidNotional.add(askNotional);
        BigDecimal bookImbalancePct = totalBookNotional.compareTo(BigDecimal.ZERO) > 0
                ? bidNotional.subtract(askNotional).multiply(HUNDRED)
                        .divide(totalBookNotional, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        BigDecimal spreadBps = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        if (book.spread() != null && book.midpoint() != null && book.midpoint().compareTo(BigDecimal.ZERO) > 0) {
            spreadBps = book.spread().multiply(TEN_THOUSAND)
                    .divide(book.midpoint(), 2, RoundingMode.HALF_UP);
        }

        // Compute MFI-14, signed money flow, and RVOL from 1m OHLCV candles
        List<MarketCandleEntity> candles = candleRepository
                .findBySymbolIgnoreCaseAndTimeframeOrderByBucketTimeAsc(inst.getSymbol(), "1m");
        int startIdx = Math.max(0, candles.size() - 20);
        List<MarketCandleEntity> window = candles.subList(startIdx, candles.size());

        BigDecimal posFlow = BigDecimal.ZERO;
        BigDecimal negFlow = BigDecimal.ZERO;
        BigDecimal netCandleFlow = BigDecimal.ZERO;
        BigDecimal totalVol = BigDecimal.ZERO;
        BigDecimal prevTypical = null;

        int mfiStart = Math.max(0, window.size() - 14);
        for (int i = 0; i < window.size(); i++) {
            MarketCandleEntity c = window.get(i);
            BigDecimal typical = c.getHighPrice().add(c.getLowPrice()).add(c.getClosePrice())
                    .divide(THREE, 6, RoundingMode.HALF_UP);
            BigDecimal rawFlow = typical.multiply(c.getVolume());
            totalVol = totalVol.add(c.getVolume());

            if (c.getClosePrice().compareTo(c.getOpenPrice()) >= 0) {
                netCandleFlow = netCandleFlow.add(rawFlow);
            } else {
                netCandleFlow = netCandleFlow.subtract(rawFlow);
            }

            if (i >= mfiStart && prevTypical != null) {
                int cmp = typical.compareTo(prevTypical);
                if (cmp > 0) {
                    posFlow = posFlow.add(rawFlow);
                } else if (cmp < 0) {
                    negFlow = negFlow.add(rawFlow);
                }
            }
            prevTypical = typical;
        }

        BigDecimal mfi;
        BigDecimal totalMf = posFlow.add(negFlow);
        if (totalMf.compareTo(BigDecimal.ZERO) == 0) {
            mfi = BigDecimal.valueOf(50).setScale(1, RoundingMode.HALF_UP);
        } else {
            mfi = posFlow.multiply(HUNDRED).divide(totalMf, 1, RoundingMode.HALF_UP);
        }

        BigDecimal rvol = BigDecimal.ONE.setScale(2, RoundingMode.HALF_UP);
        if (!window.isEmpty() && totalVol.compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal avgVol = totalVol.divide(BigDecimal.valueOf(window.size()), 4, RoundingMode.HALF_UP);
            if (avgVol.compareTo(BigDecimal.ZERO) > 0) {
                rvol = window.get(window.size() - 1).getVolume().divide(avgVol, 2, RoundingMode.HALF_UP);
            }
        }

        // Aggregate real executed taker flow
        BigDecimal takerBuy = BigDecimal.ZERO;
        BigDecimal takerSell = BigDecimal.ZERO;
        for (TradeEntity t : recentSymbolTrades) {
            if (t.getTakerSide() == OrderSide.BUY) {
                takerBuy = takerBuy.add(t.getNotional());
            } else {
                takerSell = takerSell.add(t.getNotional());
            }
        }
        BigDecimal netTradeFlow = takerBuy.subtract(takerSell);

        // Composite Flow Score (-100..+100): 45% book imbalance + 45% (MFI - 50)*2 + 10% capped session move
        BigDecimal mfiCentered = mfi.subtract(BigDecimal.valueOf(50)).multiply(BigDecimal.valueOf(2));
        BigDecimal rawScore = bookImbalancePct.multiply(new BigDecimal("0.45"))
                .add(mfiCentered.multiply(new BigDecimal("0.45")))
                .add(changePct.multiply(new BigDecimal("4.0")).max(BigDecimal.valueOf(-25)).min(BigDecimal.valueOf(25)));
        BigDecimal flowScore = rawScore.max(BigDecimal.valueOf(-100)).min(HUNDRED).setScale(1, RoundingMode.HALF_UP);

        String flowSignal = classifyFlowSignal(mfi, bookImbalancePct, changePct);

        return new InstrumentFlowRow(
                inst.getSymbol(),
                inst.getName(),
                inst.getSector(),
                inst.getAssetClass(),
                inst.getPriceScale(),
                inst.getQuantityScale(),
                inst.getLastPrice(),
                change,
                changePct,
                inst.getVolume24h(),
                book.bestBid(),
                book.bestAsk(),
                spreadBps,
                bidQty.setScale(inst.getQuantityScale(), RoundingMode.HALF_UP),
                askQty.setScale(inst.getQuantityScale(), RoundingMode.HALF_UP),
                bidNotional.setScale(2, RoundingMode.HALF_UP),
                askNotional.setScale(2, RoundingMode.HALF_UP),
                bookImbalancePct,
                restingCount,
                mfi,
                netCandleFlow.add(netTradeFlow).setScale(2, RoundingMode.HALF_UP),
                rvol,
                takerBuy.setScale(2, RoundingMode.HALF_UP),
                takerSell.setScale(2, RoundingMode.HALF_UP),
                netTradeFlow.setScale(2, RoundingMode.HALF_UP),
                recentSymbolTrades.size(),
                flowSignal,
                flowScore
        );
    }

    private static String classifyFlowSignal(BigDecimal mfi, BigDecimal imbalance, BigDecimal changePct) {
        if (mfi.compareTo(BigDecimal.valueOf(60)) >= 0 && imbalance.compareTo(BigDecimal.valueOf(10)) >= 0) {
            return "ACCUMULATION";
        }
        if (mfi.compareTo(BigDecimal.valueOf(40)) <= 0 && imbalance.compareTo(BigDecimal.valueOf(-10)) <= 0) {
            return "DISTRIBUTION";
        }
        if (imbalance.compareTo(BigDecimal.valueOf(18)) >= 0 || changePct.compareTo(BigDecimal.valueOf(1.5)) >= 0) {
            return "BID_PRESSURE";
        }
        if (imbalance.compareTo(BigDecimal.valueOf(-18)) <= 0 || changePct.compareTo(BigDecimal.valueOf(-1.5)) <= 0) {
            return "ASK_PRESSURE";
        }
        return "BALANCED";
    }

    private static List<SectorFlowSummary> aggregateSectors(List<InstrumentFlowRow> rows) {
        Map<String, List<InstrumentFlowRow>> bySector = new TreeMap<>();
        for (InstrumentFlowRow row : rows) {
            bySector.computeIfAbsent(row.sector(), k -> new ArrayList<>()).add(row);
        }

        List<SectorFlowSummary> summaries = new ArrayList<>();
        for (Map.Entry<String, List<InstrumentFlowRow>> entry : bySector.entrySet()) {
            List<InstrumentFlowRow> group = entry.getValue();
            BigDecimal count = BigDecimal.valueOf(group.size());
            BigDecimal sumChange = BigDecimal.ZERO;
            BigDecimal sumFlow = BigDecimal.ZERO;
            BigDecimal sumImb = BigDecimal.ZERO;
            BigDecimal sumVol = BigDecimal.ZERO;
            InstrumentFlowRow leader = group.get(0);

            for (InstrumentFlowRow r : group) {
                sumChange = sumChange.add(r.changePct());
                sumFlow = sumFlow.add(r.netMoneyFlowNotional());
                sumImb = sumImb.add(r.bookImbalancePct());
                sumVol = sumVol.add(r.volume24h());
                if (r.flowScore().abs().compareTo(leader.flowScore().abs()) > 0) {
                    leader = r;
                }
            }

            BigDecimal avgChange = sumChange.divide(count, 2, RoundingMode.HALF_UP);
            BigDecimal avgImb = sumImb.divide(count, 2, RoundingMode.HALF_UP);
            String dominant = sumFlow.compareTo(BigDecimal.ZERO) > 0 && avgImb.compareTo(BigDecimal.ZERO) >= 0
                    ? "INFLOW"
                    : sumFlow.compareTo(BigDecimal.ZERO) < 0 && avgImb.compareTo(BigDecimal.ZERO) <= 0
                        ? "OUTFLOW"
                        : "MIXED";

            summaries.add(new SectorFlowSummary(
                    entry.getKey(),
                    group.size(),
                    avgChange,
                    sumFlow.setScale(2, RoundingMode.HALF_UP),
                    avgImb,
                    sumVol.setScale(0, RoundingMode.HALF_UP),
                    leader.symbol(),
                    dominant
            ));
        }
        summaries.sort((a, b) -> b.netMoneyFlowNotional().abs().compareTo(a.netMoneyFlowNotional().abs()));
        return summaries;
    }
}
