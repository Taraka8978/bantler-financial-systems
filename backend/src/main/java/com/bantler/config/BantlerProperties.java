package com.bantler.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.List;

@Component
@ConfigurationProperties(prefix = "bantler")
public class BantlerProperties {

    private Security security = new Security();
    private Simulator simulator = new Simulator();

    public Security getSecurity() { return security; }
    public void setSecurity(Security security) { this.security = security; }
    public Simulator getSimulator() { return simulator; }
    public void setSimulator(Simulator simulator) { this.simulator = simulator; }

    public static class Security {
        private String sessionSecret = "change-me-to-a-64-character-random-secret-key-for-local-dev-only";
        private String cookieName = "BANTLER_SESSION";
        private boolean cookieSecure = false;
        private String cookieSameSite = "Lax";
        private long sessionTtlSeconds = 86400;
        private List<String> corsAllowedOrigins = List.of("http://localhost:5173", "http://127.0.0.1:5173");

        public String getSessionSecret() { return sessionSecret; }
        public void setSessionSecret(String sessionSecret) { this.sessionSecret = sessionSecret; }
        public String getCookieName() { return cookieName; }
        public void setCookieName(String cookieName) { this.cookieName = cookieName; }
        public boolean isCookieSecure() { return cookieSecure; }
        public void setCookieSecure(boolean cookieSecure) { this.cookieSecure = cookieSecure; }
        public String getCookieSameSite() { return cookieSameSite; }
        public void setCookieSameSite(String cookieSameSite) { this.cookieSameSite = cookieSameSite; }
        public long getSessionTtlSeconds() { return sessionTtlSeconds; }
        public void setSessionTtlSeconds(long sessionTtlSeconds) { this.sessionTtlSeconds = sessionTtlSeconds; }
        public List<String> getCorsAllowedOrigins() { return corsAllowedOrigins; }
        public void setCorsAllowedOrigins(List<String> corsAllowedOrigins) { this.corsAllowedOrigins = corsAllowedOrigins; }
    }

    public static class Simulator {
        private long seed = 20260401L;
        private BigDecimal initialPaperCash = new BigDecimal("100000.00");
        private boolean tickEnabled = true;

        public long getSeed() { return seed; }
        public void setSeed(long seed) { this.seed = seed; }
        public BigDecimal getInitialPaperCash() { return initialPaperCash; }
        public void setInitialPaperCash(BigDecimal initialPaperCash) { this.initialPaperCash = initialPaperCash; }
        public boolean isTickEnabled() { return tickEnabled; }
        public void setTickEnabled(boolean tickEnabled) { this.tickEnabled = tickEnabled; }
    }
}
