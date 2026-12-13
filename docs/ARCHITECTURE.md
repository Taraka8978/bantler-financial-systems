# Bantler Financial Systems — Architecture & Implementation Plan

## 1. Workspace Isolation

`bantler-financial-systems/` is an independent repository located at:
`c:\Users\tarak\OneDrive\Desktop\Projects\bantler-financial-systems\`

```text
bantler-financial-systems/
├── frontend/                 # React 19 + TypeScript (strict) + Vite + Tailwind + Lightweight Charts
├── backend/                  # Java (Spring Boot 3.5 modular monolith, compiled with --release 21 on JDK 26)
├── docs/                     # ARCHITECTURE.md, MARKET_RULES.md, SECURITY.md, API.md, TESTING.md, ROADMAP.md
├── scripts/                  # PowerShell helpers for local dev, verification, and synthetic data reset
├── tests/                    # End-to-end Playwright specs
├── docker-compose.yml        # PostgreSQL 16 service for Docker-enabled hosts
├── .env.example              # Placeholder-only environment configuration template
├── .gitignore
├── README.md
├── IMPLEMENTATION_STATUS.md
├── SECURITY.md
└── CONTRIBUTING.md
```

---

## 2. System Architecture (Modular Monolith)

```mermaid
flowchart LR
    UI["Bantler Markets Web App (React + TS + Vite)"] -->|HTTP-only Cookie + REST JSON /api/v1| API["Spring Boot API Layer"]
    subgraph Backend ["Bantler Backend (Spring Boot Modular Monolith)"]
        API --> Auth["Auth & Accounts Module (Spring Security + BCrypt)"]
        API --> Market["Instruments & Market Data Module"]
        API --> OrderSvc["Order & Execution Orchestrator (Transactional)"]
        API --> Portfolio["Portfolio & Append-Only Ledger Module"]
        API --> Analytics["Bantler Insights Analytics Module"]
        API --> Sim["Deterministic Market Simulator"]
        OrderSvc --> Core["Bantler Core Matching Engine (Pure Java Domain)"]
        OrderSvc --> Portfolio
        Sim -->|Synthetic Quotes & Liquidity| Core
        Sim -->|Candles & Book Snapshots| Market
    end
    Backend --> DB[("PostgreSQL 16 + Flyway\n(H2 PostgreSQL-mode fallback for local tests)")]
```

### Architectural Boundaries

1. **Bantler Core (`com.bantler.core.matching`) — Pure Domain Layer**
   - Zero Spring/JPA dependencies. Deterministic and fast to unit-test.
   - Uses `BigDecimal` with instrument-configured `tickSize` and `lotSize` validation (no `float` or `double` anywhere in pricing, quantities, or balances).
   - Implements per-instrument order books (`TreeMap<BigDecimal, ArrayDeque<RestingOrder>>` for asks ascending and bids descending) enforcing **price-time (FIFO) priority**.
   - Supports `LIMIT` and `MARKET` orders (`BUY` / `SELL`), partial fills, multi-level fills, unfilled market remainder cancellation, duplicate `clientOrderId` idempotency, and active-order cancellation.
2. **Backend Service & Persistence Layer (`com.bantler.app`)**
   - **Accounts & Auth:** Spring Security with BCrypt password hashing, HMAC-SHA256 signed HTTP-only `SameSite=Lax` session cookie (`BANTLER_SESSION`), server-side `@Valid` DTO validation, strict user-scoped ownership enforcement, and per-IP/user rate limiting on sensitive endpoints.
   - **Transactional Execution & Locking:** Order submission runs inside `@Transactional` with pessimistic locking (`PESSIMISTIC_WRITE` / `SELECT ... FOR UPDATE` on instrument & account rows) so balance/position reservations, matching, execution persistence, ledger entries, and position updates commit atomically.
   - **Append-Only Ledger & Portfolio Accounting:**
     - `account_ledger_entries` is append-only (`INITIAL_FUNDING`, `ORDER_RESERVE`, `ORDER_RELEASE`, `TRADE_DEBIT`, `TRADE_CREDIT`, `SIMULATION_RESET`).
     - Buying reserves `limitPrice * quantity` (or explicit available cash check for market orders); selling reserves held asset quantity.
     - Fills update weighted-average cost basis, realized P&L on position reductions/closures, and mark-to-market unrealized P&L against the latest simulated reference price.
   - **Deterministic Market Simulator (`com.bantler.simulator`)**
     - Seeded PRNG (`SplittableRandom`) driving synthetic OHLCV candles and resting simulated liquidity quotes.
     - Explicit lifecycle states: `RUNNING`, `PAUSED`, `STOPPED`.
     - Strictly separates synthetic market ticks from actual order-matching executions.
3. **Database & Migrations (Flyway + PostgreSQL)**
   - Versioned Flyway migrations (`V1__initial_schema.sql`, `V2__seed_instruments_and_simulator.sql`).
   - Primary target: PostgreSQL 16 (`docker-compose.yml` or native PostgreSQL). Local fallback profile (`local-h2` / `test`) runs the exact same Flyway migrations against H2 in `MODE=PostgreSQL` when PostgreSQL/Docker is not installed.
4. **Frontend (`Bantler Markets` + `Bantler Insights`)**
   - Institutional dark-ink design system (`#0B0F14` canvas, `#111722` surface, `#1E293B` 1px borders, `Plus Jakarta Sans` + tabular `JetBrains Mono`, teal `#14B8A6` primary accent, emerald/coral semantic bid/ask states).
   - Real interactive charts via `lightweight-charts`, state/caching via `@tanstack/react-query`, schema validation via `zod`, icons via `lucide-react`, E2E via Playwright.
