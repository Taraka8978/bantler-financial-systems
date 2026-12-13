package com.bantler.api;

import com.bantler.domain.entity.AccountLedgerEntryEntity;
import com.bantler.security.AuthenticatedUser;
import com.bantler.service.PortfolioService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/portfolio")
public class PortfolioController {

    private final PortfolioService portfolioService;

    public PortfolioController(PortfolioService portfolioService) {
        this.portfolioService = portfolioService;
    }

    @GetMapping
    public ResponseEntity<PortfolioService.PortfolioSummary> getPortfolio(
            @AuthenticationPrincipal AuthenticatedUser user
    ) {
        return ResponseEntity.ok(portfolioService.getPortfolio(user.userId()));
    }

    @GetMapping("/ledger")
    public ResponseEntity<Page<AccountLedgerEntryEntity>> getLedger(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "30") int size
    ) {
        int boundedSize = Math.max(1, Math.min(size, 100));
        return ResponseEntity.ok(portfolioService.getLedgerEntries(
                user.userId(), PageRequest.of(Math.max(0, page), boundedSize)));
    }
}
