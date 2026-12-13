package com.bantler;

import com.bantler.config.BantlerProperties;
import com.bantler.domain.entity.InstrumentEntity;
import com.bantler.domain.repository.InstrumentRepository;
import com.bantler.service.MarketSimulatorService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
class MarketSimulatorDeterminismTest {

    @Autowired
    private MarketSimulatorService simulatorService;

    @Autowired
    private InstrumentRepository instrumentRepository;

    @Autowired
    private BantlerProperties properties;

    @Test
    void resettingToSameSeedProducesIdenticalSyntheticPrices() {
        simulatorService.updateControl(null, "RESET", 777777L, BigDecimal.ONE, "127.0.0.1");
        simulatorService.forceStep();
        simulatorService.forceStep();
        simulatorService.forceStep();
        List<BigDecimal> run1 = instrumentRepository.findAllByOrderBySymbolAsc().stream()
                .map(InstrumentEntity::getLastPrice)
                .toList();

        simulatorService.updateControl(null, "RESET", 777777L, BigDecimal.ONE, "127.0.0.1");
        simulatorService.forceStep();
        simulatorService.forceStep();
        simulatorService.forceStep();
        List<BigDecimal> run2 = instrumentRepository.findAllByOrderBySymbolAsc().stream()
                .map(InstrumentEntity::getLastPrice)
                .toList();

        assertThat(run1).containsExactlyElementsOf(run2);
    }

    @Test
    void scheduledTickExecutesWithinTransactionWithoutSelfInvocationFailure() {
        long before = simulatorService.getState().getTickCount();
        properties.getSimulator().setTickEnabled(true);
        try {
            simulatorService.scheduledTick();
        } finally {
            properties.getSimulator().setTickEnabled(false);
        }
        long after = simulatorService.getState().getTickCount();
        assertThat(after).isEqualTo(before + 1);
    }

    @Test
    void concurrentSimulatorTicksAndOrdersDoNotDeadlock() throws Exception {
        var pool = java.util.concurrent.Executors.newFixedThreadPool(4);
        try {
            var tickFuture = pool.submit(() -> {
                for (int i = 0; i < 4; i++) {
                    simulatorService.forceStep();
                }
            });
            var readFuture = pool.submit(() -> {
                for (int i = 0; i < 10; i++) {
                    instrumentRepository.findAllByOrderBySymbolAsc();
                }
            });
            tickFuture.get(15, java.util.concurrent.TimeUnit.SECONDS);
            readFuture.get(15, java.util.concurrent.TimeUnit.SECONDS);
        } finally {
            pool.shutdownNow();
        }
    }
}
