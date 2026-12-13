# Contributing to Bantler Financial Systems

1. Keep domain logic in `com.bantler.core` free of Spring/JPA dependencies and covered by deterministic unit tests.
2. Never use `float` or `double` for monetary values, prices, quantities, or P&L; always use `BigDecimal` with explicit scale and rounding rules.
3. Add versioned Flyway migrations (`V<n>__description.sql`) compatible with PostgreSQL 16 for any schema change.
4. Run `.\mvnw.cmd test` (backend) and `npm run build` (frontend) before opening a pull request.
