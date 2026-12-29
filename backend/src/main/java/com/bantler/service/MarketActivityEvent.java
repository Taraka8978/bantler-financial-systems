package com.bantler.service;

import java.time.Instant;

/**
 * Published after transaction commit when matching books, trades, or simulator prices update.
 */
public record MarketActivityEvent(
        String reason,
        String symbol,
        Instant occurredAt
) {}
