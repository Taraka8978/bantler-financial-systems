package com.bantler.service;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

@Component
@Order(1)
public class MarketBootstrapService implements ApplicationRunner {

    private final MarketSimulatorService simulatorService;

    public MarketBootstrapService(MarketSimulatorService simulatorService) {
        this.simulatorService = simulatorService;
    }

    @Override
    public void run(ApplicationArguments args) {
        simulatorService.ensureInitialized();
    }
}
