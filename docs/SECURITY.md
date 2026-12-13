# Bantler Financial Systems — Security & Privacy Architecture

## 1. Authentication & Session Handling

- **Password Storage:** Passwords are hashed using `BCryptPasswordEncoder` (cost factor `12`). Plaintext passwords are never logged or persisted.
- **Session Cookies:** Authentication issues an HMAC-SHA256 signed session token (`SessionTokenService`, constant-time signature verification via `MessageDigest.isEqual`) inside an **HTTP-only, `SameSite=Lax`, `Path=/`** cookie (`BANTLER_SESSION`). Tokens are never stored in `localStorage` or `sessionStorage`.
- **CSRF Protection:** Enabled via Spring Security `CookieCsrfTokenRepository.withHttpOnlyFalse()` (`XSRF-TOKEN` cookie + `X-XSRF-TOKEN` header validated on all state-changing authenticated requests).
- **Security Headers:** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`.

## 2. Authorization & Data Isolation

- Every user endpoint (`/api/v1/orders`, `/api/v1/trades`, `/api/v1/portfolio`, `/api/v1/watchlists`, `/api/v1/analytics`) derives ownership strictly from the authenticated `AuthenticatedUser` principal—never from client-supplied `userId` or `accountId` parameters.
- Cross-account order reads, order cancellations, or watchlist mutations return `404 Not Found`.
- Administrative simulator controls (`POST /api/v1/simulator/control`) require `ROLE_ADMIN`. Ordinary `USER` accounts receive `403 Forbidden`.

## 3. Input Validation, Rate Limiting & Error Safety

- Request DTOs enforce Bean Validation (`@Valid`, `@Email`, `@Size`, `@DecimalMin`, `@NotNull`).
- `RateLimitFilter` enforces per-IP fixed-window rate limits on `/api/v1/auth/login`, `/api/v1/auth/register`, and `/api/v1/orders`, returning `429 RATE_LIMITED`.
- `GlobalExceptionHandler` returns structured JSON (`{ code, message, fieldErrors, timestamp }`) and never exposes stack traces, SQL queries, or internal credentials.
- All database access uses parameterized JPA/JPQL queries.

## 4. Production Configuration Requirements & Known Limitations

- **Required before non-local deployment:**
  - Replace `BANTLER_AUTH_SECRET` with a cryptographically random 64+ character secret.
  - Set `BANTLER_COOKIE_SECURE=true` behind TLS/HTTPS.
  - Configure `BANTLER_CORS_ALLOWED_ORIGINS` to your exact HTTPS frontend origin.
  - Run with `SPRING_PROFILES_ACTIVE=prod` against PostgreSQL 16 (never `local-h2`).
- **Remaining Limitations:**
  - Email verification and password recovery flows are not active in MVP because no SMTP/email delivery provider is configured.
  - Rate limiting in `RateLimitFilter` is in-memory per application instance; multi-instance deployments should place a shared rate limiter at the reverse proxy or Redis layer.
