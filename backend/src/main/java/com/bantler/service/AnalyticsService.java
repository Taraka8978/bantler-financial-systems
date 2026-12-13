package com.bantler.service;

import com.bantler.api.error.BantlerException;
import com.bantler.core.model.OrderSide;
import com.bantler.core.model.OrderStatus;
import com.bantler.domain.entity.*;
import com.bantler.domain.repository.*;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

/**
 * Bantler Insights — Explainable execution, slippage, allocation, and market trend analytics.
 */
@Service
public class AnalyticsService {

    private final AccountRepository accountRepository;
    private final OrderRepository orderRepository;
    private final TradeRepository tradeRepository;
    private final InstrumentRepository instrumentRepository;
    private final PortfolioService portfolioService;

    public AnalyticsService(
            AccountRepository accountRepository,
            OrderRepository orderRepository,
            TradeRepository tradeRepository,
            InstrumentRepository instrumentRepository,
            PortfolioService portfolioService
    ) {
        this.accountRepository = accountRepository;
        this.orderRepository = orderRepository;
        this.tradeRepository = tradeRepository;
        this.instrumentRepository = instrumentRepository;
        this.portfolioService = portfolioService;
    }

    public record SectorAllocation(String sector, BigDecimal marketValue, BigDecimal weightPct) {}

    public record InstrumentPerformance(
            String symbol,
            String name,
            String sector,
            BigDecimal lastPrice,
            BigDecimal openPrice,
            BigDecimal periodReturnPct,
            BigDecimal volume24h,
            BigDecimal spreadBps
    ) {}

    public record ExecutionMetricFormula(String name, String formula, String description) {}

    public record InsightsReport(
            long totalOrders,
            long filledOrders,
            long partiallyFilledOrders,
            long cancelledOrders,
            long rejectedOrders,
            BigDecimal fillRatePct,
            long totalTrades,
            BigDecimal totalTradedNotional,
            BigDecimal averageExecutionPrice,
            BigDecimal averageSlippageBps,
            BigDecimal cashExposurePct,
            BigDecimal investedExposurePct,
            BigDecimal largestPositionWeightPct,
            String concentrationRiskLevel,
            List<SectorAllocation> sectorAllocations,
            List<InstrumentPerformance> marketMovers,
            List<ExecutionMetricFormula> methodology
    ) {}

    @Transactional(readOnly = true)
    public InsightsReport buildInsights(UUID userId) {
        AccountEntity account = accountRepository.findByUserId(userId)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND",
                        "Account not found."));

        Specification<OrderEntity> orderSpec = (root, query, cb) -> cb.equal(root.get("accountId"), account.getId());
        List<OrderEntity> orders = orderRepository.findAll(
                orderSpec, PageRequest.of(0, 500, Sort.by(Sort.Direction.DESC, "createdAt"))
        ).getContent();

        long totalOrders = orders.size();
        long filled = orders.stream().filter(o -> o.getStatus() == OrderStatus.FILLED).count();
        long partial = orders.stream().filter(o -> o.getStatus() == OrderStatus.PARTIALLY_FILLED).count();
        long cancelled = orders.stream().filter(o -> o.getStatus() == OrderStatus.CANCELLED).count();
        long rejected = orders.stream().filter(o -> o.getStatus() == OrderStatus.REJECTED).count();

        BigDecimal totalOrderedQty = BigDecimal.ZERO;
        BigDecimal totalFilledQty = BigDecimal.ZERO;
        BigDecimal slippageBpsSum = BigDecimal.ZERO;
        long slippageSamples = 0;

        for (OrderEntity order : orders) {
            if (order.getStatus() != OrderStatus.REJECTED) {
                totalOrderedQty = totalOrderedQty.add(order.getQuantity());
                totalFilledQty = totalFilledQty.add(order.getFilledQuantity());
            }
            if (order.getAverageFillPrice() != null
                    && order.getReferencePriceAtSubmit() != null
                    && order.getReferencePriceAtSubmit().compareTo(BigDecimal.ZERO) > 0) {
                // Positive slippage bps = adverse execution relative to submit-time reference price
                BigDecimal diff = order.getSide() == OrderSide.BUY
                        ? order.getAverageFillPrice().subtract(order.getReferencePriceAtSubmit())
                        : order.getReferencePriceAtSubmit().subtract(order.getAverageFillPrice());
                BigDecimal bps = diff.multiply(BigDecimal.valueOf(10_000))
                        .divide(order.getReferencePriceAtSubmit(), 2, RoundingMode.HALF_UP);
                slippageBpsSum = slippageBpsSum.add(bps);
                slippageSamples++;
            }
        }

        BigDecimal fillRatePct = totalOrderedQty.compareTo(BigDecimal.ZERO) > 0
                ? totalFilledQty.multiply(BigDecimal.valueOf(100))
                        .divide(totalOrderedQty, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        BigDecimal avgSlippageBps = slippageSamples > 0
                ? slippageBpsSum.divide(BigDecimal.valueOf(slippageSamples), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        Specification<TradeEntity> tradeSpec = (root, query, cb) -> cb.or(
                cb.equal(root.get("buyerAccountId"), account.getId()),
                cb.equal(root.get("sellerAccountId"), account.getId())
        );
        List<TradeEntity> trades = tradeRepository.findAll(
                tradeSpec, PageRequest.of(0, 500, Sort.by(Sort.Direction.DESC, "executedAt"))
        ).getContent();

        BigDecimal totalNotional = BigDecimal.ZERO;
        BigDecimal totalTradeQty = BigDecimal.ZERO;
        for (TradeEntity t : trades) {
            totalNotional = totalNotional.add(t.getNotional());
            totalTradeQty = totalTradeQty.add(t.getQuantity());
        }
        BigDecimal avgExecPrice = totalTradeQty.compareTo(BigDecimal.ZERO) > 0
                ? totalNotional.divide(totalTradeQty, 4, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);

        PortfolioService.PortfolioSummary portfolio = portfolioService.getPortfolio(userId);
        BigDecimal totalEquity = portfolio.totalPortfolioValue();
        BigDecimal cashExposurePct = totalEquity.compareTo(BigDecimal.ZERO) > 0
                ? portfolio.cashBalance().multiply(BigDecimal.valueOf(100))
                        .divide(totalEquity, 2, RoundingMode.HALF_UP)
                : BigDecimal.valueOf(100).setScale(2, RoundingMode.HALF_UP);
        BigDecimal investedExposurePct = BigDecimal.valueOf(100).subtract(cashExposurePct);

        Map<String, BigDecimal> sectorValues = new LinkedHashMap<>();
        BigDecimal largestWeight = BigDecimal.ZERO;
        for (PortfolioService.PositionView p : portfolio.positions()) {
            if (p.quantity().compareTo(BigDecimal.ZERO) > 0) {
                sectorValues.merge(p.sector(), p.marketValue(), BigDecimal::add);
                if (p.weightPct().compareTo(largestWeight) > 0) {
                    largestWeight = p.weightPct();
                }
            }
        }

        List<SectorAllocation> sectorAllocations = new ArrayList<>();
        for (Map.Entry<String, BigDecimal> entry : sectorValues.entrySet()) {
            BigDecimal weight = totalEquity.compareTo(BigDecimal.ZERO) > 0
                    ? entry.getValue().multiply(BigDecimal.valueOf(100))
                            .divide(totalEquity, 2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;
            sectorAllocations.add(new SectorAllocation(entry.getKey(), entry.getValue(), weight));
        }

        String concentrationRisk = largestWeight.compareTo(BigDecimal.valueOf(35)) > 0
                ? "HIGH"
                : (largestWeight.compareTo(BigDecimal.valueOf(18)) > 0 ? "MODERATE" : "BALANCED");

        List<InstrumentPerformance> marketMovers = instrumentRepository.findAllByOrderBySymbolAsc().stream()
                .map(inst -> {
                    BigDecimal ret = inst.getOpenPrice().compareTo(BigDecimal.ZERO) > 0
                            ? inst.getLastPrice().subtract(inst.getOpenPrice())
                                    .multiply(BigDecimal.valueOf(100))
                                    .divide(inst.getOpenPrice(), 2, RoundingMode.HALF_UP)
                            : BigDecimal.ZERO;
                    return new InstrumentPerformance(
                            inst.getSymbol(), inst.getName(), inst.getSector(),
                            inst.getLastPrice(), inst.getOpenPrice(), ret,
                            inst.getVolume24h(), inst.getBaseSpreadBps()
                    );
                })
                .sorted((a, b) -> b.periodReturnPct().abs().compareTo(a.periodReturnPct().abs()))
                .toList();

        List<ExecutionMetricFormula> methodology = List.of(
                new ExecutionMetricFormula(
                        "Quantity Fill Rate",
                        "sum(filled_quantity) / sum(submitted_quantity) * 100",
                        "Measures proportion of accepted non-rejected order volume executed on Bantler Core."
                ),
                new ExecutionMetricFormula(
                        "Execution Slippage (bps)",
                        "side_sign * (avg_fill_price - reference_price_at_submit) / reference_price_at_submit * 10,000",
                        "Positive bps indicates adverse price drift versus submit-time simulated reference price; negative indicates price improvement."
                ),
                new ExecutionMetricFormula(
                        "Average Simulated Execution Price",
                        "sum(trade_notional) / sum(trade_quantity)",
                        "Volume-weighted mean execution price across simulated fills."
                ),
                new ExecutionMetricFormula(
                        "Concentration Risk Tier",
                        "max(position_market_value / total_equity * 100)",
                        "BALANCED (<18%), MODERATE (18%-35%), HIGH (>35% single-instrument allocation)."
                )
        );

        return new InsightsReport(
                totalOrders, filled, partial, cancelled, rejected, fillRatePct,
                trades.size(), totalNotional, avgExecPrice, avgSlippageBps,
                cashExposurePct, investedExposurePct, largestWeight, concentrationRisk,
                sectorAllocations, marketMovers, methodology
        );
    }
}
