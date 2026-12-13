package com.bantler.api;

import org.springframework.core.env.Environment;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Arrays;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class HealthController {

    private final Environment environment;

    public HealthController(Environment environment) {
        this.environment = environment;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        String[] activeProfiles = environment.getActiveProfiles();
        String profile = activeProfiles.length > 0 ? String.join(",", activeProfiles) : "default";
        boolean demoAccountsEnabled = Arrays.stream(activeProfiles)
                .anyMatch(p -> "local-h2".equalsIgnoreCase(p) || "dev".equalsIgnoreCase(p));
        return ResponseEntity.ok(Map.of(
                "status", "UP",
                "service", "bantler-backend",
                "product", "Bantler Markets",
                "simulationDisclaimer", "Simulated paper-trading platform only. Not a licensed broker or exchange.",
                "profile", profile,
                "demoAccountsEnabled", demoAccountsEnabled,
                "timestamp", Instant.now().toString()
        ));
    }
}
