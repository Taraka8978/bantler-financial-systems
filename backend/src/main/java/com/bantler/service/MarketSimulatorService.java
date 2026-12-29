package com.bantler.service;

import com.bantler.config.BantlerProperties;
import com.bantler.core.matching.OrderBook;
import com.bantler.core.model.OrderSide;
import com.bantler.core.model.OrderStatus;
import com.bantler.core.model.OrderType;
import com.bantler.core.model.RestingOrder;
import com.bantler.domain.entity.*;
import com.bantler.domain.repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class MarketSimulatorService {

    private static final Logger log = LoggerFactory.getLogger(MarketSimulatorService.class);
    public static final String SIMULATOR_EMAIL = "simulator@bantler.system";
    private static final BigDecimal SIM_CASH = new BigDecimal("1000000000.00");
    private static final BigDecimal SIM_INVENTORY = new BigDecimal("1000000");

    private final SimulatorStateRepository simulatorStateRepository;
    private final InstrumentRepository instrumentRepository;
    private final MarketCandleRepository candleRepository;
    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final PositionRepository positionRepository;
    private final OrderRepository orderRepository;
    private final MatchingEngineRegistry engineRegistry;
    private final OrderService orderService;
    private final PasswordEncoder passwordEncoder;
    private final BantlerProperties properties;
    private final AuditService auditService;
    private final TransactionTemplate transactionTemplate;
    private final ApplicationEventPublisher eventPublisher;

    public MarketSimulatorService(
            SimulatorStateRepository simulatorStateRepository,
            InstrumentRepository instrumentRepository,
            MarketCandleRepository candleRepository,
            UserRepository userRepository,
            AccountRepository accountRepository,
            PositionRepository positionRepository,
            OrderRepository orderRepository,
            MatchingEngineRegistry engineRegistry,
            OrderService orderService,
            PasswordEncoder passwordEncoder,
            BantlerProperties properties,
            AuditService auditService,
            TransactionTemplate transactionTemplate,
            ApplicationEventPublisher eventPublisher
    ) {
        this.simulatorStateRepository = simulatorStateRepository;
        this.instrumentRepository = instrumentRepository;
        this.candleRepository = candleRepository;
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.positionRepository = positionRepository;
        this.orderRepository = orderRepository;
        this.engineRegistry = engineRegistry;
        this.orderService = orderService;
        this.passwordEncoder = passwordEncoder;
        this.properties = properties;
        this.auditService = auditService;
        this.transactionTemplate = transactionTemplate;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public synchronized void ensureInitialized() {
        AccountEntity simAccount = ensureSimulatorAccount();
        List<InstrumentEntity> instruments = instrumentRepository.findAllByOrderBySymbolAsc();
        SimulatorStateEntity state = getOrCreateState();

        for (InstrumentEntity inst : instruments) {
            ensureSimulatorInventory(simAccount.getId(), inst.getSymbol());
            if (candleRepository.countBySymbolIgnoreCase(inst.getSymbol()) == 0) {
                seedDeterministicCandles(inst, state.getSeed());
            }
        }

        engineRegistry.initializeFromDatabase();

        if ("RUNNING".equalsIgnoreCase(state.getStatus()) || "PAUSED".equalsIgnoreCase(state.getStatus())) {
            for (InstrumentEntity inst : instruments) {
                if (engineRegistry.getEngine().snapshot(inst.getSymbol(), 1, Instant.now()).bids().isEmpty()) {
                    refreshLiquidityQuotes(inst, simAccount, state.getSeed(), state.getTickCount());
                }
            }
        }
    }

    @Scheduled(fixedDelay = 3000, initialDelay = 3000)
    public void scheduledTick() {
        if (!properties.getSimulator().isTickEnabled()) {
            return;
        }
        try {
            stepSimulationIfRunning();
        } catch (Exception ex) {
            log.warn("Simulator tick skipped due to transient condition: {}", ex.getMessage());
        }
    }

    public synchronized SimulatorStateEntity stepSimulationIfRunning() {
        SimulatorStateEntity state = transactionTemplate.execute(status -> getOrCreateState());
        if (state == null || !"RUNNING".equalsIgnoreCase(state.getStatus())) {
            return state;
        }
        return executeTick(state);
    }

    public synchronized SimulatorStateEntity forceStep() {
        SimulatorStateEntity state = transactionTemplate.execute(status -> getOrCreateState());
        return executeTick(Objects.requireNonNull(state));
    }

    public synchronized SimulatorStateEntity updateControl(
            UUID adminUserId,
            String action,
            Long seedOverride,
            BigDecimal volatilityMultiplier,
            String clientIp
    ) {
        String normalized = action.trim().toUpperCase(Locale.ROOT);
        SimulatorStateEntity state = transactionTemplate.execute(tx -> {
            SimulatorStateEntity s = getOrCreateState();
            Instant now = Instant.now();
            switch (normalized) {
                case "START", "RESUME" -> {
                    s.setStatus("RUNNING");
                    if (volatilityMultiplier != null) {
                        s.setVolatilityMultiplier(volatilityMultiplier);
                    }
                    s.setUpdatedAt(now);
                    simulatorStateRepository.save(s);
                }
                case "PAUSE" -> {
                    s.setStatus("PAUSED");
                    s.setUpdatedAt(now);
                    simulatorStateRepository.save(s);
                }
                case "STOP" -> {
                    s.setStatus("STOPPED");
                    s.setUpdatedAt(now);
                    simulatorStateRepository.save(s);
                }
                case "RESET" -> {
                    long newSeed = seedOverride != null ? seedOverride : properties.getSimulator().getSeed();
                    s.setSeed(newSeed);
                    s.setTickCount(0);
                    s.setStatus("RUNNING");
                    if (volatilityMultiplier != null) {
                        s.setVolatilityMultiplier(volatilityMultiplier);
                    }
                    s.setLastTickAt(now);
                    s.setUpdatedAt(now);
                    simulatorStateRepository.save(s);
                }
                default -> throw new IllegalArgumentException("Unsupported simulator action: " + action);
            }
            auditService.record(adminUserId, "SIMULATOR_CONTROL", "SIMULATOR", "PRIMARY", clientIp,
                    "Action=" + normalized + ", status=" + s.getStatus() + ", seed=" + s.getSeed());
            return s;
        });

        List<String> symbols = instrumentRepository.findAllByOrderBySymbolAsc()
                .stream()
                .map(InstrumentEntity::getSymbol)
                .toList();

        if ("START".equals(normalized) || "RESUME".equals(normalized)) {
            for (String symbol : symbols) {
                transactionTemplate.executeWithoutResult(tx -> {
                    AccountEntity simAccount = ensureSimulatorAccount();
                    instrumentRepository.findBySymbolForUpdate(symbol).ifPresent(inst ->
                            refreshLiquidityQuotes(inst, simAccount, state.getSeed(), state.getTickCount()));
                });
            }
        } else if ("STOP".equals(normalized)) {
            for (String symbol : symbols) {
                transactionTemplate.executeWithoutResult(tx -> {
                    AccountEntity simAccount = ensureSimulatorAccount();
                    instrumentRepository.findBySymbolForUpdate(symbol).ifPresent(inst ->
                            clearSymbolSimulatorQuotes(inst.getSymbol(), simAccount));
                });
            }
        } else if ("RESET".equals(normalized)) {
            for (String symbol : symbols) {
                transactionTemplate.executeWithoutResult(tx -> {
                    AccountEntity simAccount = ensureSimulatorAccount();
                    instrumentRepository.findBySymbolForUpdate(symbol).ifPresent(inst -> {
                        clearSymbolSimulatorQuotes(inst.getSymbol(), simAccount);
                        Instant now = Instant.now();
                        inst.setLastPrice(inst.getReferencePrice());
                        inst.setOpenPrice(inst.getReferencePrice());
                        inst.setHighPrice(inst.getReferencePrice());
                        inst.setLowPrice(inst.getReferencePrice());
                        inst.setUpdatedAt(now);
                        instrumentRepository.save(inst);
                        refreshLiquidityQuotes(inst, simAccount, state.getSeed(), 0L);
                    });
                });
            }
        }

        return state;
    }

    @Transactional(readOnly = true)
    public SimulatorStateEntity getState() {
        return getOrCreateState();
    }

    /**
     * Advances each instrument inside its own short transaction so lock ordering is strictly
     * Instrument(single symbol) -> Account -> Position, preventing cross-instrument deadlocks.
     */
    private SimulatorStateEntity executeTick(SimulatorStateEntity initialState) {
        long nextTick = initialState.getTickCount() + 1;
        Instant now = Instant.now();
        List<String> activeSymbols = instrumentRepository.findAllByOrderBySymbolAsc().stream()
                .filter(InstrumentEntity::isActive)
                .map(InstrumentEntity::getSymbol)
                .toList();

        for (String symbol : activeSymbols) {
            transactionTemplate.executeWithoutResult(tx -> tickSingleSymbol(symbol, initialState, nextTick, now));
        }

        SimulatorStateEntity updated = transactionTemplate.execute(tx -> {
            SimulatorStateEntity fresh = getOrCreateState();
            fresh.setTickCount(nextTick);
            fresh.setLastTickAt(now);
            fresh.setUpdatedAt(now);
            return simulatorStateRepository.save(fresh);
        });
        eventPublisher.publishEvent(new MarketActivityEvent("TICK", "ALL", now));
        return updated;
    }

    private void tickSingleSymbol(String symbol, SimulatorStateEntity state, long nextTick, Instant now) {
        InstrumentEntity lockedInst = instrumentRepository.findBySymbolForUpdate(symbol).orElse(null);
        if (lockedInst == null || !lockedInst.isActive()) {
            return;
        }
        AccountEntity simAccount = ensureSimulatorAccount();

        long symHash = lockedInst.getSymbol().hashCode();
        SplittableRandom rng = new SplittableRandom(state.getSeed() ^ (nextTick * 0x9E3779B97F4A7C15L) ^ symHash);

        double vol = lockedInst.getBaseVolatility().doubleValue()
                * state.getVolatilityMultiplier().doubleValue();
        double z = nextGaussian(rng);
        double meanReversion = 0.03 * (lockedInst.getReferencePrice().doubleValue()
                - lockedInst.getLastPrice().doubleValue()) / lockedInst.getReferencePrice().doubleValue();
        double pctMove = Math.max(-0.025, Math.min(0.025, z * vol + meanReversion));

        BigDecimal rawNext = lockedInst.getLastPrice().multiply(BigDecimal.valueOf(1.0 + pctMove));
        BigDecimal stepped = roundToTick(rawNext, lockedInst.getTickSize(), lockedInst.getPriceScale());
        BigDecimal floor = lockedInst.getReferencePrice().multiply(new BigDecimal("0.40"))
                .setScale(lockedInst.getPriceScale(), RoundingMode.HALF_UP);
        if (stepped.compareTo(floor) < 0) {
            stepped = floor;
        }

        lockedInst.setLastPrice(stepped);
        if (stepped.compareTo(lockedInst.getHighPrice()) > 0) {
            lockedInst.setHighPrice(stepped);
        }
        if (stepped.compareTo(lockedInst.getLowPrice()) < 0) {
            lockedInst.setLowPrice(stepped);
        }
        BigDecimal syntheticVolDelta = BigDecimal.valueOf(rng.nextInt(15, 140));
        lockedInst.setVolume24h(lockedInst.getVolume24h().add(syntheticVolDelta));
        lockedInst.setUpdatedAt(now);
        instrumentRepository.save(lockedInst);

        updateLiveCandle(lockedInst.getSymbol(), "1m", now.truncatedTo(ChronoUnit.MINUTES), stepped, syntheticVolDelta);
        updateLiveCandle(lockedInst.getSymbol(), "5m", truncateMinutes(now, 5), stepped, syntheticVolDelta);
        updateLiveCandle(lockedInst.getSymbol(), "1h", now.truncatedTo(ChronoUnit.HOURS), stepped, syntheticVolDelta);
        updateLiveCandle(lockedInst.getSymbol(), "1d", now.truncatedTo(ChronoUnit.DAYS), stepped, syntheticVolDelta);

        refreshLiquidityQuotes(lockedInst, simAccount, state.getSeed(), nextTick);
    }

    private void refreshLiquidityQuotes(InstrumentEntity inst, AccountEntity simAccount, long seed, long tick) {
        clearSymbolSimulatorQuotes(inst.getSymbol(), simAccount);

        SplittableRandom rng = new SplittableRandom(seed ^ (tick * 31L) ^ inst.getSymbol().hashCode());
        BigDecimal mid = inst.getLastPrice();
        BigDecimal halfSpread = mid.multiply(inst.getBaseSpreadBps())
                .divide(BigDecimal.valueOf(20_000), inst.getPriceScale() + 2, RoundingMode.HALF_UP)
                .max(inst.getTickSize());

        for (int level = 0; level < 5; level++) {
            BigDecimal offset = halfSpread.add(inst.getTickSize().multiply(BigDecimal.valueOf(level * 2L)));
            BigDecimal bidPrice = roundToTick(mid.subtract(offset), inst.getTickSize(), inst.getPriceScale());
            BigDecimal askPrice = roundToTick(mid.add(offset), inst.getTickSize(), inst.getPriceScale());
            BigDecimal bidQty = BigDecimal.valueOf(rng.nextInt(40, 220)).multiply(inst.getLotSize())
                    .setScale(inst.getQuantityScale(), RoundingMode.UNNECESSARY);
            BigDecimal askQty = BigDecimal.valueOf(rng.nextInt(40, 220)).multiply(inst.getLotSize())
                    .setScale(inst.getQuantityScale(), RoundingMode.UNNECESSARY);

            if (bidPrice.compareTo(BigDecimal.ZERO) > 0) {
                try {
                    orderService.submitOrderForAccount(
                            simAccount.getId(), null,
                            "SIM-B-" + inst.getSymbol() + "-" + tick + "-" + level + "-" + UUID.randomUUID().toString().substring(0, 6),
                            inst.getSymbol(), OrderSide.BUY, OrderType.LIMIT, bidQty, bidPrice, "127.0.0.1", false
                    );
                } catch (Exception ignored) {
                }
            }
            if (askPrice.compareTo(BigDecimal.ZERO) > 0) {
                try {
                    orderService.submitOrderForAccount(
                            simAccount.getId(), null,
                            "SIM-S-" + inst.getSymbol() + "-" + tick + "-" + level + "-" + UUID.randomUUID().toString().substring(0, 6),
                            inst.getSymbol(), OrderSide.SELL, OrderType.LIMIT, askQty, askPrice, "127.0.0.1", false
                    );
                } catch (Exception ignored) {
                }
            }
        }
    }

    private void clearSymbolSimulatorQuotes(String symbol, AccountEntity simAccount) {
        Optional<OrderBook> bookOpt = engineRegistry.getEngine().getBook(symbol);
        if (bookOpt.isPresent()) {
            List<RestingOrder> removed = bookOpt.get().removeAllByAccount(simAccount.getId());
            if (!removed.isEmpty()) {
                AccountEntity lockedSim = accountRepository.findByIdForUpdate(simAccount.getId()).orElse(simAccount);
                PositionEntity simPos = positionRepository.findByAccountIdAndSymbolForUpdate(lockedSim.getId(), symbol).orElse(null);
                BigDecimal cashToRelease = BigDecimal.ZERO;
                BigDecimal qtyToRelease = BigDecimal.ZERO;
                Instant now = Instant.now();

                for (RestingOrder r : removed) {
                    OrderEntity entity = orderRepository.findById(r.getOrderId()).orElse(null);
                    if (entity != null && entity.getStatus().isActiveOnBook()) {
                        if (entity.getSide() == OrderSide.BUY) {
                            cashToRelease = cashToRelease.add(entity.getReservedAmount());
                            entity.setReservedAmount(BigDecimal.ZERO);
                        } else {
                            qtyToRelease = qtyToRelease.add(entity.getRemainingQuantity());
                        }
                        entity.setStatus(OrderStatus.CANCELLED);
                        entity.setRemainingQuantity(BigDecimal.ZERO);
                        entity.setUpdatedAt(now);
                        orderRepository.save(entity);
                    }
                }
                if (cashToRelease.compareTo(BigDecimal.ZERO) > 0) {
                    lockedSim.setReservedCash(lockedSim.getReservedCash().subtract(cashToRelease).max(BigDecimal.ZERO));
                    lockedSim.setUpdatedAt(now);
                    accountRepository.save(lockedSim);
                }
                if (simPos != null && qtyToRelease.compareTo(BigDecimal.ZERO) > 0) {
                    simPos.setReservedQuantity(simPos.getReservedQuantity().subtract(qtyToRelease).max(BigDecimal.ZERO));
                    simPos.setUpdatedAt(now);
                    positionRepository.save(simPos);
                }
            }
        }
    }

    private void seedDeterministicCandles(InstrumentEntity inst, long seed) {
        seedTimeframe(inst, seed, "1m", 90, ChronoUnit.MINUTES, 1);
        seedTimeframe(inst, seed, "5m", 60, ChronoUnit.MINUTES, 5);
        seedTimeframe(inst, seed, "1h", 48, ChronoUnit.HOURS, 1);
        seedTimeframe(inst, seed, "1d", 30, ChronoUnit.DAYS, 1);
    }

    private void seedTimeframe(
            InstrumentEntity inst,
            long seed,
            String timeframe,
            int count,
            ChronoUnit unit,
            int stepUnits
    ) {
        SplittableRandom rng = new SplittableRandom(seed ^ inst.getSymbol().hashCode() ^ timeframe.hashCode());
        double vol = inst.getBaseVolatility().doubleValue() * Math.sqrt(stepUnits) * 1.4;
        double[] closes = new double[count];
        closes[count - 1] = inst.getLastPrice().doubleValue();
        for (int i = count - 2; i >= 0; i--) {
            double move = nextGaussian(rng) * vol;
            closes[i] = Math.max(inst.getTickSize().doubleValue(), closes[i + 1] / (1.0 + move));
        }

        Instant endBucket = unit == ChronoUnit.MINUTES
                ? truncateMinutes(Instant.now(), stepUnits)
                : Instant.now().truncatedTo(unit);

        List<MarketCandleEntity> batch = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            long offset = (long) (count - 1 - i) * stepUnits;
            Instant bucketTime = endBucket.minus(offset, unit);
            double prevClose = i == 0 ? closes[0] * (1.0 - nextGaussian(rng) * vol * 0.3) : closes[i - 1];
            double close = closes[i];
            double high = Math.max(prevClose, close) * (1.0 + Math.abs(nextGaussian(rng)) * vol * 0.45);
            double low = Math.min(prevClose, close) * (1.0 - Math.abs(nextGaussian(rng)) * vol * 0.45);

            MarketCandleEntity c = new MarketCandleEntity();
            c.setId(UUID.randomUUID());
            c.setSymbol(inst.getSymbol());
            c.setTimeframe(timeframe);
            c.setBucketTime(bucketTime);
            c.setOpenPrice(roundToTick(BigDecimal.valueOf(prevClose), inst.getTickSize(), inst.getPriceScale()));
            c.setHighPrice(roundToTick(BigDecimal.valueOf(high), inst.getTickSize(), inst.getPriceScale()));
            c.setLowPrice(roundToTick(BigDecimal.valueOf(low), inst.getTickSize(), inst.getPriceScale()));
            c.setClosePrice(roundToTick(BigDecimal.valueOf(close), inst.getTickSize(), inst.getPriceScale()));
            c.setVolume(BigDecimal.valueOf(rng.nextInt(120, 1800) * (long) stepUnits).setScale(4, RoundingMode.HALF_UP));
            batch.add(c);
        }
        candleRepository.saveAll(batch);
    }

    private void updateLiveCandle(
            String symbol,
            String timeframe,
            Instant bucketTime,
            BigDecimal price,
            BigDecimal volumeDelta
    ) {
        Optional<MarketCandleEntity> existing =
                candleRepository.findBySymbolIgnoreCaseAndTimeframeAndBucketTime(symbol, timeframe, bucketTime);
        if (existing.isPresent()) {
            MarketCandleEntity c = existing.get();
            c.setClosePrice(price);
            if (price.compareTo(c.getHighPrice()) > 0) c.setHighPrice(price);
            if (price.compareTo(c.getLowPrice()) < 0) c.setLowPrice(price);
            c.setVolume(c.getVolume().add(volumeDelta));
            candleRepository.save(c);
        } else {
            MarketCandleEntity c = new MarketCandleEntity();
            c.setId(UUID.randomUUID());
            c.setSymbol(symbol);
            c.setTimeframe(timeframe);
            c.setBucketTime(bucketTime);
            c.setOpenPrice(price);
            c.setHighPrice(price);
            c.setLowPrice(price);
            c.setClosePrice(price);
            c.setVolume(volumeDelta.setScale(4, RoundingMode.HALF_UP));
            candleRepository.save(c);
        }
    }

    private AccountEntity ensureSimulatorAccount() {
        UserEntity user = userRepository.findByEmailIgnoreCase(SIMULATOR_EMAIL).orElseGet(() -> {
            Instant now = Instant.now();
            UserEntity u = new UserEntity();
            u.setId(UUID.randomUUID());
            u.setEmail(SIMULATOR_EMAIL);
            u.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
            u.setFullName("Bantler Synthetic Liquidity Engine");
            u.setRole("SYSTEM");
            u.setActive(false);
            u.setCreatedAt(now);
            u.setUpdatedAt(now);
            return userRepository.save(u);
        });

        return accountRepository.findByUserId(user.getId()).orElseGet(() -> {
            Instant now = Instant.now();
            AccountEntity a = new AccountEntity();
            a.setId(UUID.randomUUID());
            a.setUserId(user.getId());
            a.setAccountCode("BTL-SIM-LP");
            a.setCurrency("USD");
            a.setCashBalance(SIM_CASH);
            a.setReservedCash(BigDecimal.ZERO);
            a.setInitialCash(SIM_CASH);
            a.setCreatedAt(now);
            a.setUpdatedAt(now);
            return accountRepository.save(a);
        });
    }

    private void ensureSimulatorInventory(UUID simAccountId, String symbol) {
        if (positionRepository.findByAccountIdAndSymbolIgnoreCase(simAccountId, symbol).isEmpty()) {
            PositionEntity pos = new PositionEntity();
            pos.setId(UUID.randomUUID());
            pos.setAccountId(simAccountId);
            pos.setSymbol(symbol);
            pos.setQuantity(SIM_INVENTORY);
            pos.setReservedQuantity(BigDecimal.ZERO);
            pos.setAverageCostBasis(BigDecimal.ONE);
            pos.setRealizedPnl(BigDecimal.ZERO);
            pos.setUpdatedAt(Instant.now());
            positionRepository.save(pos);
        }
    }

    private SimulatorStateEntity getOrCreateState() {
        return simulatorStateRepository.findById("PRIMARY").orElseGet(() -> {
            Instant now = Instant.now();
            SimulatorStateEntity s = new SimulatorStateEntity();
            s.setId("PRIMARY");
            s.setStatus("RUNNING");
            s.setSeed(properties.getSimulator().getSeed());
            s.setTickCount(0);
            s.setTickIntervalMs(2500);
            s.setVolatilityMultiplier(BigDecimal.ONE);
            s.setLastTickAt(now);
            s.setUpdatedAt(now);
            return simulatorStateRepository.save(s);
        });
    }

    private static BigDecimal roundToTick(BigDecimal value, BigDecimal tickSize, int scale) {
        BigDecimal steps = value.divide(tickSize, 0, RoundingMode.HALF_UP);
        BigDecimal rounded = steps.multiply(tickSize).setScale(scale, RoundingMode.HALF_UP);
        return rounded.compareTo(BigDecimal.ZERO) <= 0 ? tickSize.setScale(scale, RoundingMode.HALF_UP) : rounded;
    }

    private static Instant truncateMinutes(Instant instant, int bucketMinutes) {
        long epochMinutes = instant.getEpochSecond() / 60;
        long truncated = (epochMinutes / bucketMinutes) * bucketMinutes;
        return Instant.ofEpochSecond(truncated * 60);
    }

    private static double nextGaussian(SplittableRandom rng) {
        double u1 = Math.max(1e-9, rng.nextDouble());
        double u2 = rng.nextDouble();
        return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    }
}
