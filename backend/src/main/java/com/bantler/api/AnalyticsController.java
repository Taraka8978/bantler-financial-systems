package com.bantler.api;

import com.bantler.security.AuthenticatedUser;
import com.bantler.service.AnalyticsService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/analytics")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/insights")
    public ResponseEntity<AnalyticsService.InsightsReport> getInsights(
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return ResponseEntity.ok(analyticsService.buildInsights(user.userId()));
    }
}
