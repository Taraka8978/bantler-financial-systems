# Bantler Financial Systems — Testing & Verification Guide

## 1. Backend Test Suite (`backend/`)

Run all unit, matching-engine concurrency, accounting, Flyway/JPA, security, and simulator determinism tests:

```powershell
cd backend
.\mvnw.cmd test
```

### Coverage Areas

- `MatchingEngineTest`: Empty book behavior, price-time FIFO ordering, multi-level market sweeps, partial fills & cancellation, tick/lot rejection, duplicate IDs, self-trade prevention, concurrent order submissions.
- `PortfolioAccountingTest`: Weighted-average cost basis updates, partial sells, realized P&L, full position closure, unrealized mark-to-market P&L.
- `BantlerApplicationTests`: Spring Boot context & `/api/v1/health`.
- `BantlerIntegrationTests`: End-to-end MockMvc HTTP/cookie/CSRF flows across registration, order reserve/fill/cancel, rejections, portfolio reconciliation, analytics insights, cross-user isolation, admin role enforcement, and DB rollback book reload.
- `MarketSimulatorDeterminismTest`: Verifies identical synthetic price output for identical seed after `RESET` + stepped ticks.

## 2. Frontend Checks (`frontend/`)

```powershell
cd frontend
npm run typecheck
npm run build
```

## 3. End-to-End Browser Verification (`tests/`)

Playwright tests verify live full-stack journeys across desktop (`1440x900`) and mobile (`390x844` / `320x700`) viewports when both backend (`:8080`) and frontend (`:5173`) are running.

## 4. Known Test Environment Notes

- Local backend integration tests run against H2 in `MODE=PostgreSQL` (`application-test.yml`) because PostgreSQL and Docker are not installed on this workstation. Verify against live PostgreSQL 16 (`docker compose up -d postgres` + `SPRING_PROFILES_ACTIVE=dev`) when PostgreSQL is available.
