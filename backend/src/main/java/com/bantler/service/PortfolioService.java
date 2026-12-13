package com.bantler.service;

import com.bantler.api.error.BantlerException;
import com.bantler.core.accounting.PortfolioAccounting;
import com.bantler.domain.entity.*;
import com.bantler.domain.repository.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

@Service
public class PortfolioService {

    private final AccountRepository accountRepository;
    private final PositionRepository positionRepository;
    private final InstrumentRepository instrumentRepository;
    private final AccountLedgerEntryRepository ledgerRepository;
    private final PortfolioSnapshotRepository snapshotRepository;

    public PortfolioService(
            AccountRepository accountRepository,
            PositionRepository positionRepository,
            InstrumentRepository instrumentRepository,
            AccountLedgerEntryRepository ledgerRepository,
            PortfolioSnapshotRepository snapshotRepository
    ) {
        this.accountRepository = accountRepository;
        this.positionRepository = positionRepository;
        this.instrumentRepository = instrumentRepository;
        this.ledgerRepository = ledgerRepository;
        this.snapshotRepository = snapshotRepository;
    }

    public record PositionView(
            String symbol,
            String instrumentName,
            String sector,
            BigDecimal quantity,
            BigDecimal reservedQuantity,
            BigDecimal availableQuantity,
            BigDecimal averageCostBasis,
            BigDecimal markPrice,
            BigDecimal marketValue,
            BigDecimal unrealizedPnl,
            BigDecimal unrealizedPnlPct,
            BigDecimal realizedPnl,
            BigDecimal weightPct
    ) {}

    public record PortfolioSummary(
            String accountCode,
            String currency,
            BigDecimal initialCash,
            BigDecimal cashBalance,
            BigDecimal reservedCash,
            BigDecimal availableCash,
            BigDecimal totalMarketValue,
            BigDecimal totalPortfolioValue,
            BigDecimal totalRealizedPnl,
            BigDecimal totalUnrealizedPnl,
            BigDecimal netReturnPct,
            List<PositionView> positions,
            List<PortfolioSnapshotEntity> equityHistory
    ) {}

    @Transactional(readOnly = true)
    public PortfolioSummary getPortfolio(UUID userId) {
        AccountEntity account = accountRepository.findByUserId(userId)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND",
                        "Trading account not found."));

        Map<String, InstrumentEntity> instruments = new HashMap<>();
        for (InstrumentEntity inst : instrumentRepository.findAllByOrderBySymbolAsc()) {
            instruments.put(inst.getSymbol(), inst);
        }

        List<PositionEntity> entities = positionRepository.findByAccountIdOrderBySymbolAsc(account.getId());

        BigDecimal totalMarketValue = BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
        BigDecimal totalRealized = BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);
        BigDecimal totalUnrealized = BigDecimal.ZERO.setScale(4, RoundingMode.HALF_UP);

        List<PositionView> rawPositions = new ArrayList<>();
        for (PositionEntity pos : entities) {
            totalRealized = totalRealized.add(pos.getRealizedPnl());
            if (pos.getQuantity().compareTo(BigDecimal.ZERO) <= 0 && pos.getRealizedPnl().compareTo(BigDecimal.ZERO) == 0) {
                continue;
            }
            InstrumentEntity inst = instruments.get(pos.getSymbol());
            BigDecimal markPrice = inst != null ? inst.getLastPrice() : pos.getAverageCostBasis();
            BigDecimal mktVal = PortfolioAccounting.computeMarketValue(pos.getQuantity(), markPrice);
            BigDecimal unreal = PortfolioAccounting.computeUnrealizedPnl(pos.toState(), markPrice);
            BigDecimal costNotional = pos.getQuantity().multiply(pos.getAverageCostBasis());
            BigDecimal unrealPct = costNotional.compareTo(BigDecimal.ZERO) > 0
                    ? unreal.multiply(BigDecimal.valueOf(100)).divide(costNotional, 2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

            totalMarketValue = totalMarketValue.add(mktVal);
            totalUnrealized = totalUnrealized.add(unreal);

            rawPositions.add(new PositionView(
                    pos.getSymbol(),
                    inst != null ? inst.getName() : pos.getSymbol(),
                    inst != null ? inst.getSector() : "Other",
                    pos.getQuantity(),
                    pos.getReservedQuantity(),
                    pos.getAvailableQuantity(),
                    pos.getAverageCostBasis(),
                    markPrice,
                    mktVal,
                    unreal,
                    unrealPct,
                    pos.getRealizedPnl(),
                    BigDecimal.ZERO
            ));
        }

        BigDecimal totalPortfolioValue = account.getCashBalance().add(totalMarketValue);
        List<PositionView> weightedPositions = new ArrayList<>();
        for (PositionView p : rawPositions) {
            BigDecimal weight = totalPortfolioValue.compareTo(BigDecimal.ZERO) > 0
                    ? p.marketValue().multiply(BigDecimal.valueOf(100))
                            .divide(totalPortfolioValue, 2, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
            weightedPositions.add(new PositionView(
                    p.symbol(), p.instrumentName(), p.sector(), p.quantity(), p.reservedQuantity(),
                    p.availableQuantity(), p.averageCostBasis(), p.markPrice(), p.marketValue(),
                    p.unrealizedPnl(), p.unrealizedPnlPct(), p.realizedPnl(), weight
            ));
        }

        BigDecimal netReturnPct = account.getInitialCash().compareTo(BigDecimal.ZERO) > 0
                ? totalPortfolioValue.subtract(account.getInitialCash())
                        .multiply(BigDecimal.valueOf(100))
                        .divide(account.getInitialCash(), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);

        List<PortfolioSnapshotEntity> history =
                snapshotRepository.findTop100ByAccountIdOrderByCapturedAtAsc(account.getId());

        return new PortfolioSummary(
                account.getAccountCode(),
                account.getCurrency(),
                account.getInitialCash(),
                account.getCashBalance(),
                account.getReservedCash(),
                account.getAvailableCash(),
                totalMarketValue,
                totalPortfolioValue,
                totalRealized,
                totalUnrealized,
                netReturnPct,
                weightedPositions,
                history
        );
    }

    @Transactional(readOnly = true)
    public Page<AccountLedgerEntryEntity> getLedgerEntries(UUID userId, Pageable pageable) {
        AccountEntity account = accountRepository.findByUserId(userId)
                .orElseThrow(() -> new BantlerException(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND",
                        "Trading account not found."));
        return ledgerRepository.findByAccountIdOrderByCreatedAtDesc(account.getId(), pageable);
    }
}
