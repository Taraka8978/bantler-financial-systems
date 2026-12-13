package com.bantler.api;

import com.bantler.security.AuthenticatedUser;
import com.bantler.service.WatchlistService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/watchlists")
public class WatchlistController {

    private final WatchlistService watchlistService;

    public WatchlistController(WatchlistService watchlistService) {
        this.watchlistService = watchlistService;
    }

    public record CreateWatchlistRequest(@NotBlank @Size(min = 1, max = 80) String name) {}
    public record AddSymbolRequest(@NotBlank @Size(min = 1, max = 24) String symbol) {}

    public record WatchlistResponse(
            UUID id,
            String name,
            boolean isDefault,
            List<InstrumentController.InstrumentResponse> items
    ) {}

    @GetMapping
    public ResponseEntity<List<WatchlistResponse>> list(@AuthenticationPrincipal AuthenticatedUser user) {
        List<WatchlistResponse> views = watchlistService.getUserWatchlists(user.userId()).stream()
                .map(WatchlistController::toResponse)
                .toList();
        return ResponseEntity.ok(views);
    }

    @PostMapping
    public ResponseEntity<WatchlistResponse> create(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody CreateWatchlistRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(toResponse(watchlistService.createWatchlist(user.userId(), request.name())));
    }

    @PostMapping("/{watchlistId}/items")
    public ResponseEntity<WatchlistResponse> addSymbol(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID watchlistId,
            @Valid @RequestBody AddSymbolRequest request
    ) {
        return ResponseEntity.ok(toResponse(watchlistService.addSymbol(user.userId(), watchlistId, request.symbol())));
    }

    @DeleteMapping("/{watchlistId}/items/{symbol}")
    public ResponseEntity<WatchlistResponse> removeSymbol(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable UUID watchlistId,
            @PathVariable String symbol
    ) {
        return ResponseEntity.ok(toResponse(watchlistService.removeSymbol(user.userId(), watchlistId, symbol)));
    }

    private static WatchlistResponse toResponse(WatchlistService.WatchlistView view) {
        return new WatchlistResponse(
                view.id(),
                view.name(),
                view.isDefault(),
                view.instruments().stream().map(InstrumentController::toInstrumentResponse).toList()
        );
    }
}
