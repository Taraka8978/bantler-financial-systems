# Bantler Financial Systems

> **"Where Markets Meet Intelligence."**  
> **Flagship Product:** Bantler Markets · **Core Engine:** Bantler Core · **Analytics:** Bantler Insights

Bantler Financial Systems is a full-stack **simulated paper-trading and market analytics platform** engineered with a Java/Spring Boot modular monolith backend, a deterministic `BigDecimal` FIFO order-matching engine, PostgreSQL/Flyway persistence (with local H2 PostgreSQL-mode fallback), and a React/TypeScript/Tailwind trading terminal.

> **Disclaimer:** Bantler Markets is strictly a paper-trading and educational market-simulation platform. It does not execute real orders, connect to licensed exchanges, manage real funds, or provide investment advice. All branding is provisional.

---

## Technology Stack

- **Frontend:** React 19, TypeScript (`strict: true`), Vite 6, Tailwind CSS, TradingView `lightweight-charts`, `@tanstack/react-query`, `lucide-react`, `zod`
- **Backend:** Java 21 bytecode (`--release 21` on JDK 26), Spring Boot 3.5, Spring Web, Spring Security, Spring Data JPA, Flyway, Bean Validation, SpringDoc OpenAPI, JUnit 5
- **Database:** PostgreSQL 16 (via Docker Compose or native install), with an H2 `MODE=PostgreSQL` fallback profile (`local-h2`) for zero-dependency local runs

---

## Repository Structure

```text
bantler-financial-systems/
├── backend/                  # Spring Boot modular monolith + Bantler Core matching engine
├── frontend/                 # Bantler Markets React + TypeScript application
├── docs/                     # Architecture, Market Rules, Security, API, Testing, Roadmap
├── scripts/                  # PowerShell helpers (scripts/dev.ps1)
├── tests/                    # Playwright E2E test suite
├── docker-compose.yml        # PostgreSQL 16 service
├── .env.example              # Placeholder-only environment template
├── IMPLEMENTATION_STATUS.md  # Verified build/test status and progress log
├── SECURITY.md
└── CONTRIBUTING.md
```

---

## Prerequisites

- **JDK 21+** (configured for Oracle JDK 26 at `C:\Program Files\Java\jdk-26` with `--release 21`)
- **Maven Wrapper:** Included (`backend/mvnw.cmd` / `backend/mvnw` — automatically provisions Apache Maven 3.9.9)
- **Node.js 22+ & npm 10+**
- **PostgreSQL 16 or Docker** *(optional for `local-h2` fallback; required for PostgreSQL `dev`/`prod` profiles)*

---

## Quick Start (Windows PowerShell)

### 1. Run Backend Tests

```powershell
cd backend
.\mvnw.cmd test
```

### 2. Start Backend (`local-h2` fallback or PostgreSQL `dev`)

**Option A — Zero-dependency local H2 (PostgreSQL compatibility mode):**
```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

**Option B — With Docker PostgreSQL 16:**
```powershell
copy .env.example .env
docker compose up -d postgres
cd backend
$env:SPRING_PROFILES_ACTIVE = "dev"
.\mvnw.cmd spring-boot:run
```

Backend API runs on `http://127.0.0.1:8080`. OpenAPI UI: `http://127.0.0.1:8080/swagger-ui.html`.

### 3. Start Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. Vite proxies `/api/*` directly to `http://127.0.0.1:8080`.

### 4. Production Frontend Build & Typecheck

```powershell
cd frontend
npm run build
```

### 5. Local Development Demo Accounts (`local-h2` / `dev` profiles only)

- **Demo Trader (`USER`):** `trader@bantler.local` / `BantlerDemo!2026`
- **Simulator Admin (`ADMIN`):** `admin@bantler.local` / `BantlerAdmin!2026`
- Or register a new simulated paper-trading account directly via the UI (`$100,000.00` initial paper cash).

---

## Troubleshooting

- **Java `javapath` hangs on Windows:** Set `JAVA_HOME=C:\Program Files\Java\jdk-26` (handled automatically by `backend/mvnw.cmd` and `scripts/dev.ps1`).
- **Resetting local H2 synthetic database:** Stop the backend and remove `backend/data/bantler*` before restarting.
- **Database unavailable:** If `dev` or `prod` PostgreSQL cannot be reached, verify `BANTLER_DB_URL`, `BANTLER_DB_USERNAME`, and `BANTLER_DB_PASSWORD`, or switch to `SPRING_PROFILES_ACTIVE=local-h2`.
