package com.bantler.service;

import org.springframework.context.event.EventListener;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Lightweight Server-Sent Events broadcaster notifying connected frontends immediately
 * whenever simulator ticks settle or matching-engine orders execute/cancel.
 */
@Service
public class MarketStreamService {

    private static final long STREAM_TIMEOUT_MS = 25_000L;
    private static final int MAX_SUBSCRIBERS = 200;

    private final List<SseEmitter> emitters = new CopyOnWriteArrayList<>();

    public SseEmitter subscribe() {
        while (emitters.size() >= MAX_SUBSCRIBERS && !emitters.isEmpty()) {
            SseEmitter oldest = emitters.remove(0);
            oldest.complete();
        }

        SseEmitter emitter = new SseEmitter(STREAM_TIMEOUT_MS);
        emitters.add(emitter);
        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> {
            emitters.remove(emitter);
            emitter.complete();
        });
        emitter.onError(ex -> emitters.remove(emitter));

        try {
            emitter.send(SseEmitter.event()
                    .name("connected")
                    .data(Map.of("status", "connected", "timestamp", Instant.now().toString()), MediaType.APPLICATION_JSON));
        } catch (IOException ex) {
            emitters.remove(emitter);
        }
        return emitter;
    }

    @EventListener
    public void onMarketActivity(MarketActivityEvent event) {
        if (emitters.isEmpty()) {
            return;
        }
        Map<String, Object> payload = Map.of(
                "reason", event.reason(),
                "symbol", event.symbol(),
                "timestamp", event.occurredAt().toString()
        );
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event()
                        .name("market-tick")
                        .data(payload, MediaType.APPLICATION_JSON));
            } catch (Exception ex) {
                emitters.remove(emitter);
            }
        }
    }
}
