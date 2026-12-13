# Bantler Financial Systems — Manual Production Deployment Guide

This guide explains how to deploy **Bantler Financial Systems** manually without exposing secrets or using local H2 data in production.

> **Architecture:**  
> 1. **PostgreSQL 16** (Managed DB: Render Postgres, Railway Postgres, Supabase, or Neon)  
> 2. **Java 25 Spring Boot Backend** (`backend/Dockerfile`, profile `prod`)  
> 3. **React + Vite Static Frontend** (`frontend/`, hosted on Vercel, Render Static Site, or Netlify)

---

## Step 1: Provision Free PostgreSQL 16 (Neon Recommended)

Create a free PostgreSQL 16 database on **[Neon](https://neon.tech)** (recommended for Render because Neon's direct endpoint supports IPv4 out of the box; if using Supabase, use its IPv4 **Session Pooler** host on port `5432` rather than the IPv6-only direct `db.*.supabase.co` host).
- Copy Host, Port (`5432`), Database name, Username, and Password.
- Construct the JDBC URL:
  ```text
  jdbc:postgresql://<HOST>:5432/<DATABASE>?sslmode=require
  ```
- Flyway migrations (`V1__initial_schema.sql`, `V2__seed_instruments.sql`) run automatically on backend boot.

---

## Step 2: Deploy the Backend (`backend/Dockerfile`)

Deploy the `backend/` folder as a **Docker Web Service** (e.g., on **Render** or **Railway**):
- **Root Directory:** `backend`
- **Runtime:** Docker (`backend/Dockerfile`)
- **Health Check Path:** `/api/v1/health`

Set these **Environment Variables** on the backend service:

| Variable | Example / Requirement |
| :--- | :--- |
| `SPRING_PROFILES_ACTIVE` | `prod` (disables local demo users and uses PostgreSQL) |
| `BANTLER_DB_URL` | `jdbc:postgresql://<HOST>:5432/<DATABASE>?sslmode=require` |
| `BANTLER_DB_USERNAME` | `<your-db-user>` |
| `BANTLER_DB_PASSWORD` | `<your-db-password>` |
| `BANTLER_AUTH_SECRET` | Random 64+ character string (generate with `openssl rand -hex 32`) |
| `BANTLER_COOKIE_SECURE` | `true` (required over HTTPS) |
| `BANTLER_COOKIE_SAME_SITE` | `Lax` (if frontend proxies `/api/*` on the same domain) or `None` (if frontend calls backend cross-origin) |
| `BANTLER_CORS_ALLOWED_ORIGINS` | `https://<your-frontend-domain>` |
| `BANTLER_SIMULATOR_SEED` | `20260401` |
| `BANTLER_INITIAL_PAPER_CASH` | `100000.00` |

Verify after deploy:
```text
GET https://<your-backend-domain>/api/v1/health
```
Expected response: `{"status":"UP","service":"bantler-backend",...}`.

---

## Step 3: Deploy the Frontend (`frontend/`)

### Recommended Option A: Same-Domain Proxy via Vercel (Best for Cookies + CSRF)
1. Import your GitHub repository in **Vercel**.
2. Set **Root Directory** to `frontend`.
3. **Build Command:** `npm run build` · **Output Directory:** `dist`.
4. Add a `frontend/vercel.json` (replacing `<your-backend-domain>`) so `/api/*` proxies seamlessly to your backend on the same origin:
   ```json
   {
     "rewrites": [
       {
         "source": "/api/:path*",
         "destination": "https://<your-backend-domain>/api/:path*"
       }
     ]
   }
   ```
5. Leave `VITE_API_BASE_URL` unset and keep `BANTLER_COOKIE_SAME_SITE=Lax` + `BANTLER_CORS_ALLOWED_ORIGINS=https://<your-vercel-domain>` on the backend.

### Option B: Direct Cross-Origin Frontend (Netlify / Render Static / Vercel without rewrite)
1. Set **Root Directory** to `frontend`, **Build Command** `npm run build`, **Output Directory** `dist`.
2. Set frontend build environment variable:
   - `VITE_API_BASE_URL=https://<your-backend-domain>`
3. On the backend, set:
   - `BANTLER_COOKIE_SECURE=true`
   - `BANTLER_COOKIE_SAME_SITE=None`
   - `BANTLER_CORS_ALLOWED_ORIGINS=https://<your-frontend-domain>`

---

## Step 4: Post-Deploy Verification Checklist

1. Open `https://<your-frontend-domain>` and confirm the live simulated instruments & `BTLX` order book render.
2. Register a new account (`#register`) — verify `$100,000.00` simulated cash is funded.
3. Submit a resting limit order and a market order; verify fills, cancellations, and portfolio P&L persist across a browser reload.
4. Confirm `trader@bantler.local` / `admin@bantler.local` are **not** seeded in `prod`.
