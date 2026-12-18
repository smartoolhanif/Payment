# PayNest — SMS-Based MFS Auto Payment Verification Gateway

PayNest is a full-stack payment automation platform for Bangladeshi mobile financial services (**bKash**, **Nagad**, **Rocket**, **Upay**) plus **Binance Pay**. Merchants install the tiny companion Android app (`PayNest Verify`) to forward only whitelisted payment SMS over signed HTTPS requests; PayNest parses TrxIDs, matches pending invoices, updates the hosted checkout in real time, and sends HMAC-signed webhooks back to merchant sites.

---

## Repository Structure

| Path | Description |
| --- | --- |
| `/` (`src/`, `public/`) | React 19 + Vite + Tailwind v4 SPA (landing page, auth, merchant dashboard `/app/*`, hosted checkout `/pay`, `/pay/demo`, `/l/:slug`, admin panel `/admin/*`, API docs `/docs`) |
| `/backend` | Standalone Express + TypeScript + SQLite (`better-sqlite3`) REST API (`/api/v1`), SMS parser, matching engine, HMAC webhook dispatcher, seed script, and unit tests |
| `/android-app` | Minimal native Kotlin Android app (`com.paynest.verify`) with **zero third-party dependencies** (target APK ≤ 500 KB), offline SQLite queue, HMAC signing, and `BUILD.md` |
| `/examples/php-checkout` | Generic PHP 8+ checkout with CSRF, invoice creation, HMAC webhook verification, and status confirmation |
| `/examples/woocommerce-paynest` | Ready-to-install WordPress / WooCommerce payment gateway plugin skeleton (`WC_Gateway_PayNest`, HPOS-compatible) |

---

## 1. Frontend Quick Start (Mock Mode)

The web app runs out of the box using a localStorage-backed mock API (`VITE_USE_MOCK="true"`):

```bash
npm install
npm run dev
```

Build and type-check:

```bash
npm run build
npx tsc --noEmit
```

### Demo Accounts (Mock Mode)

| Role | Email | Password |
| --- | --- | --- |
| Merchant | `merchant@demo.com` | `merchant123` |
| Admin | `admin@demo.com` | `admin123` |

### Hosted Checkout Demo TrxIDs (`/pay/demo`)

- Any valid 8–12 alphanumeric TrxID (e.g. `DK49X8P2Q1`) → **Completed**
- `WRONG1234` → **amount_mismatch**
- `USED1234` → **duplicate_trx**
- `BLK12345` → **blocked_trx**

---

## 2. Backend Setup (`/backend`)

```bash
cd backend
cp .env.example .env   # Fill in JWT_SECRET, SEED_DEMO_PASSWORD, SEED_ADMIN_PASSWORD, CORS_ORIGIN, APP_PUBLIC_URL
npm install
npm run seed
npm run dev            # Development server on http://localhost:4000
```

Run unit tests (SMS parser, matcher, duplicate/blocked/mismatch handling, webhook HMAC, device signature & replay protection):

```bash
cd backend
npm test
```

Production build:

```bash
cd backend
npm run build
npm start              # Runs node dist/server.js
```

---

## 3. Environment Variables

### Frontend (`/.env.example`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_USE_MOCK` | `true` | Set to `false` to talk directly to the live `/backend` API |
| `VITE_API_BASE_URL` | `/api/v1` | Base URL for the backend REST API |

### Backend (`/backend/.env.example`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | Express listening port |
| `NODE_ENV` | `development` | Set `production` to enable `Secure` cookies |
| `DATABASE_PATH` | `./data/paynest.sqlite` | Path to the SQLite database file |
| `CORS_ORIGIN` | `http://localhost:3000` | Allowed frontend origin for CORS & CSRF origin check |
| `APP_PUBLIC_URL` | `http://localhost:3000` | Public URL used when generating hosted `payment_url` links |
| `JWT_SECRET` | *(required in prod)* | Secret used to sign HttpOnly auth session cookies |
| `SEED_DEMO_PASSWORD` | *(optional)* | Password assigned to seeded merchant user |
| `SEED_ADMIN_PASSWORD` | *(optional)* | Password assigned to seeded admin user |

---

## 4. Android Companion App (`/android-app`)

Zero third-party dependencies, R8 full mode, resource shrinking, and vector-only launcher icon keep the signed release APK well under **500 KB**.

See [`android-app/BUILD.md`](./android-app/BUILD.md) for keystore generation (`./generate-keystore.sh`), `./gradlew assembleRelease`, SHA-256 verification, and Xiaomi/MIUI/Oppo/Vivo Autostart instructions.

---

## 5. API Endpoint Map (`/api/v1`)

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Liveness check |
| `POST` | `/auth/register` | Public | Register merchant account (14-day trial) |
| `POST` | `/auth/login` | Public | Authenticate & issue HttpOnly session cookie |
| `POST` | `/auth/logout` | Public | Clear session cookie |
| `GET` | `/plans` | Public | List active plans |
| `POST` | `/invoices` | `X-Brand-Key` | Create payment invoice & return `payment_url` |
| `GET` | `/invoices/:id` | Public | Get invoice status, method, TrxID, expiry |
| `POST` | `/invoices/:id/verify` | Public | Verify customer TrxID against ingested SMS |
| `POST` | `/invoices/:id/cancel` | Public | Cancel pending invoice |
| `GET` | `/device/config` | HMAC Device | Fetch sender whitelist & min app version |
| `POST` | `/device/heartbeat` | HMAC Device | Update online status, battery, version |
| `POST` | `/device/sms` | HMAC Device | Upload whitelisted payment SMS |
| `GET` | `/brands` | Cookie | List merchant brands |
| `POST` | `/brands` | Cookie + CSRF | Create brand & return one-time key/secret |
| `GET` | `/admin/overview` | Admin Cookie | Platform KPI counts |

---

## 6. Production Deployment (VPS + Nginx + PM2)

1. Build frontend (`npm run build` at root) and serve `/dist` statically via Nginx.
2. Build backend (`cd backend && npm run build`) and run under PM2:
   ```bash
   pm2 start dist/server.js --name paynest-api
   pm2 save
   ```
3. Configure Nginx with HTTPS (Let's Encrypt / Certbot) to serve the SPA and proxy `/api/v1/` to `http://127.0.0.1:4000`:
   ```nginx
   server {
       listen 443 ssl http2;
       server_name paynest.yourdomain.com;

       root /var/www/paynest/dist;
       index index.html;

       location /api/v1/ {
           proxy_pass http://127.0.0.1:4000/api/v1/;
           proxy_http_version 1.1;
           proxy_set_header Host $host;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }

       location / {
           try_files $uri $uri/ /index.html;
       }
   }
   ```
4. Back up `backend/data/paynest.sqlite` daily using `sqlite3 paynest.sqlite ".backup '/backups/paynest-$(date +%F).sqlite'"`.
5. Keep `JWT_SECRET`, `PAYNEST_KS_PASS`, and merchant Brand Keys out of Git.

---

## 7. Sensible Defaults & Notes

- Default language is **Bangla (`bn`, Hind Siliguri)** with a toggle for **English (`en`, Inter)** and monospace **JetBrains Mono** for TrxIDs, keys, and code.
- Brand name (`PayNest`) is centralized in `/src/config/brand.ts` and editable in Admin Settings.
- Original placeholder SVG badges for bKash, Nagad, Rocket, Upay, and Binance live in `/public/assets/methods/`.
- Webhook retries use exponential backoff at **1m, 5m, 30m, 2h, and 12h** and block private/loopback URLs (SSRF guard).
- Device authentication enforces a **±5-minute** timestamp window and stores nonces to block replay attacks.
