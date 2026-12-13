package com.bantler.security;

import com.bantler.config.BantlerProperties;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;

/**
 * Signs and verifies stateless HMAC-SHA256 session tokens stored inside HTTP-only cookies.
 */
@Service
public class SessionTokenService {

    private static final String HMAC_ALG = "HmacSHA256";
    private final BantlerProperties properties;

    public SessionTokenService(BantlerProperties properties) {
        this.properties = properties;
    }

    public String createToken(AuthenticatedUser user, Instant now) {
        long exp = now.plusSeconds(properties.getSecurity().getSessionTtlSeconds()).getEpochSecond();
        String payload = user.userId() + "|" + user.email() + "|" + user.role() + "|" + exp;
        String encodedPayload = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        String signature = sign(encodedPayload);
        return encodedPayload + "." + signature;
    }

    public Optional<AuthenticatedUser> verifyToken(String token, Instant now) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        String[] parts = token.split("\\.");
        if (parts.length != 2) {
            return Optional.empty();
        }
        String encodedPayload = parts[0];
        String providedSig = parts[1];
        String expectedSig = sign(encodedPayload);
        if (!MessageDigest.isEqual(
                expectedSig.getBytes(StandardCharsets.UTF_8),
                providedSig.getBytes(StandardCharsets.UTF_8))) {
            return Optional.empty();
        }
        try {
            String decoded = new String(Base64.getUrlDecoder().decode(encodedPayload), StandardCharsets.UTF_8);
            String[] fields = decoded.split("\\|", 4);
            if (fields.length != 4) {
                return Optional.empty();
            }
            UUID userId = UUID.fromString(fields[0]);
            String email = fields[1];
            String role = fields[2];
            long exp = Long.parseLong(fields[3]);
            if (now.getEpochSecond() >= exp) {
                return Optional.empty();
            }
            return Optional.of(new AuthenticatedUser(userId, email, role));
        } catch (IllegalArgumentException ex) {
            return Optional.empty();
        }
    }

    private String sign(String data) {
        try {
            Mac mac = Mac.getInstance(HMAC_ALG);
            byte[] keyBytes = properties.getSecurity().getSessionSecret().getBytes(StandardCharsets.UTF_8);
            mac.init(new SecretKeySpec(keyBytes, HMAC_ALG));
            byte[] sigBytes = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(sigBytes);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to compute session token signature", ex);
        }
    }
}
