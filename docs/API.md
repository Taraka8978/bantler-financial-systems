# Bantler Financial Systems — API Documentation

Interactive OpenAPI 3 specification and Swagger UI are served by the backend when running:

- **OpenAPI JSON:** `GET /v3/api-docs`
- **Swagger UI:** `GET /swagger-ui.html`

## Core REST Endpoints (`/api/v1`)

| Domain | Method & Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| Health | `GET /api/v1/health` | Public | Application & profile health |
| Auth | `GET /api/v1/auth/csrf` | Public | Issues `XSRF-TOKEN` cookie |
| Auth | `POST /api/v1/auth/register` | Public | Register account + `$100,000` paper cash + cookie |
| Auth | `POST /api/v1/auth/login` | Public | Authenticate & issue HTTP-only `BANTLER_SESSION` cookie |
| Auth | `POST /api/v1/auth/logout` | Cookie + CSRF | Clears session cookie |
| Auth | `GET /api/v1/auth/me`, `PATCH /profile` | Authenticated | Current user/account & profile update |
| Markets | `GET /api/v1/instruments`, `GET /api/v1/instruments/{symbol}` | Public | Synthetic instruments search & metadata |
| Markets | `GET /api/v1/market/{symbol}/candles?timeframe=1m` | Public | OHLCV synthetic candles (`1m`, `5m`, `1h`, `1d`) |
| Markets | `GET /api/v1/market/{symbol}/orderbook?depth=10` | Public | Aggregated price-level bids/asks snapshot |
| Markets | `GET /api/v1/market/{symbol}/trades` | Public | Recent simulated market executions |
| Watchlists | `GET /api/v1/watchlists`, `POST`, `POST /{id}/items`, `DELETE /{id}/items/{symbol}` | Authenticated | User-scoped watchlist management |
| Orders | `POST /api/v1/orders` | Authenticated + CSRF | Submit `LIMIT` or `MARKET` order |
| Orders | `GET /api/v1/orders`, `GET /{id}`, `POST /{id}/cancel` | Authenticated | Paginated orders, event history, and cancel |
| Trades | `GET /api/v1/trades` | Authenticated | Paginated account trade executions |
| Portfolio | `GET /api/v1/portfolio`, `GET /api/v1/portfolio/ledger` | Authenticated | Positions, P&L, equity curve, append-only ledger |
| Analytics | `GET /api/v1/analytics/insights` | Authenticated | Bantler Insights fill rate, slippage, concentration |
| Simulator | `GET /api/v1/simulator/status` | Public | Current status (`RUNNING`/`PAUSED`/`STOPPED`) & tick |
| Simulator | `POST /api/v1/simulator/control` | `ROLE_ADMIN` + CSRF | `START`, `PAUSE`, `STOP`, `STEP`, `RESET` |
