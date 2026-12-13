package com.bantler.api;

import com.bantler.domain.entity.SimulatorStateEntity;
import com.bantler.security.AuthenticatedUser;
import com.bantler.service.MarketSimulatorService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;

@RestController
@RequestMapping("/api/v1/simulator")
public class SimulatorController {

    private final MarketSimulatorService simulatorService;

    public SimulatorController(MarketSimulatorService simulatorService) {
        this.simulatorService = simulatorService;
    }

    public record SimulatorStatusResponse(
            String status,
            long seed,
            long tickCount,
            int tickIntervalMs,
            BigDecimal volatilityMultiplier,
            Instant lastTickAt,
            String disclaimer
    ) {}

    public record SimulatorControlRequest(
            @NotBlank String action,
            Long seed,
            @DecimalMin("0.1") @DecimalMax("5.0") BigDecimal volatilityMultiplier
    ) {}

    @GetMapping("/status")
    public ResponseEntity<SimulatorStatusResponse> status() {
        return ResponseEntity.ok(toResponse(simulatorService.getState()));
    }

    @PostMapping("/control")
    public ResponseEntity<SimulatorStatusResponse> control(
            @AuthenticationPrincipal AuthenticatedUser admin,
            @Valid @RequestBody SimulatorControlRequest request,
            HttpServletRequest httpRequest
    ) {
        if ("STEP".equalsIgnoreCase(request.action().trim())) {
            return ResponseEntity.ok(toResponse(simulatorService.forceStep()));
        }
        SimulatorStateEntity updated = simulatorService.updateControl(
                admin.userId(), request.action(), request.seed(), request.volatilityMultiplier(),
                httpRequest.getRemoteAddr()
        );
        return ResponseEntity.ok(toResponse(updated));
    }

    private static SimulatorStatusResponse toResponse(SimulatorStateEntity s) {
        return new SimulatorStatusResponse(
                s.getStatus(),
                s.getSeed(),
                s.getTickCount(),
                s.getTickIntervalMs(),
                s.getVolatilityMultiplier(),
                s.getLastTickAt(),
                "Synthetic seeded simulation only. Not connected to any live exchange."
        );
    }
}
