package com.bantler.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Lightweight fixed-window rate limiter protecting auth and order submission endpoints.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MS = 60_000L;
    private static final int AUTH_LIMIT_PER_MIN = 60;
    private static final int ORDER_LIMIT_PER_MIN = 180;

    private final Map<String, WindowCounter> counters = new ConcurrentHashMap<>();

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String path = request.getRequestURI();
        String method = request.getMethod();

        int limit = 0;
        String bucket = null;
        if ("POST".equalsIgnoreCase(method) && (path.startsWith("/api/v1/auth/login") || path.startsWith("/api/v1/auth/register"))) {
            limit = AUTH_LIMIT_PER_MIN;
            bucket = "auth";
        } else if ("POST".equalsIgnoreCase(method) && path.startsWith("/api/v1/orders")) {
            limit = ORDER_LIMIT_PER_MIN;
            bucket = "orders";
        }

        if (bucket != null) {
            String key = bucket + ":" + resolveClientIp(request);
            long now = System.currentTimeMillis();
            WindowCounter counter = counters.compute(key, (k, existing) -> {
                if (existing == null || now - existing.windowStart >= WINDOW_MS) {
                    return new WindowCounter(now);
                }
                return existing;
            });
            if (counter.count.incrementAndGet() > limit) {
                response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                response.getWriter().write("""
                        {"code":"RATE_LIMITED","message":"Too many requests. Please wait briefly before retrying.","fieldErrors":{},"timestamp":"%s"}
                        """.formatted(Instant.now().toString()));
                return;
            }
        }
        filterChain.doFilter(request, response);
    }

    private static String resolveClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }

    private static final class WindowCounter {
        final long windowStart;
        final AtomicInteger count = new AtomicInteger(0);

        WindowCounter(long windowStart) {
            this.windowStart = windowStart;
        }
    }
}
