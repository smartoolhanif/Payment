# PayNest — SMS-Based MFS Auto Payment Verification Gateway

PayNest is a full-stack payment automation platform for Bangladeshi mobile financial services (**bKash**, **Nagad**, **Rocket**, **Upay**) plus **Binance Pay**. Merchants install the tiny companion Android app (`PayNest Verify`) to forward only whitelisted payment SMS over signed HTTPS requests; PayNest parses TrxIDs, matches pending invoices, updates the hosted checkout in real time, and sends HMAC-signed webhooks back to merchant sites.

---

## Repository Structure

| Path | Description |
| --- | --- |
| `/` (`src/`, `public/`) | React 19 + Vite + Tailwind v4 SPA (landing page, auth, blog, merchant dashboard `/app/*`, hosted checkout `/pay`, `/pay/demo`, `/l/:slug`, full Admin v2 control panel `/admin/*`, API docs `/docs`) |
| `/backend` | Standalone Express + TypeScript + SQLite (`better-sqlite3`) REST API (`/api/v1`), SMS parser, matching engine, HMAC webhook dispatcher, crawler SEO prerender middleware, dynamic `/sitemap.xml` & `/robots.txt`, RBAC & Phase A–G admin routers, seed script, and unit tests |
| `/android-app` | Minimal native Kotlin Android app (`com.paynest.verify`) with **zero third-party dependencies** (target APK ≤ 500 KB), offline SQLite queue, HMAC signing, and `BUILD.md` |
| `/examples/php-checkout` | Generic PHP 8+ checkout with CSRF, invoice creation, HMAC webhook verification, and status confirmation |
| `/examples/woocommerce-paynest` | Ready-to-install WordPress / WooCommerce payment gateway plugin skeleton (`WC_Gateway_PayNest`, HPOS-compatible) |

---

## 1. Frontend Quick Start (Mock Mode)

The web app runs out of the box using a localStorage-backed mock API (`VITE_USE_MOCK="true"`) seeded with **24 users (21 merchants across Trial, Pro & Business plans)**, plan orders, coupons, platform invoices, SEO pages, blogs, support tickets, email templates, fraud flags, blocklist entries, and affiliate payouts:

```bash
npm install
npm run dev
```

Build, type-check, and run Admin v2 smoke tests:

```bash
npm run build
npx tsc --noEmit
npx tsx --test backend/tests/admin_v2.test.ts
```

### Demo Accounts (Mock Mode)

| Role | Email | Password | Access Scope |
| --- | --- | --- | --- |
| Merchant | `merchant@demo.com` | `merchant123` | Merchant dashboard (`/app`) |
| Super Admin | `admin@demo.com` | `admin123` | Full Admin v2 panel (`/admin`) |
| Support Staff | `support@demo.com` | `support123` | Users, tickets, devices, live chat |
| Finance Lead | `finance@demo.com` | `finance123` | Plan orders, invoices, coupons, affiliates |

### Hosted Checkout Demo TrxIDs (`/pay/demo`)

- Any valid 8–12 alphanumeric TrxID (e.g. `DK49X8P2Q1`) → **Completed**
- `WRONG1234` → **amount_mismatch**
- `USED1234` → **duplicate_trx**
- `BLK12345` → **blocked_trx**

---

## 2. Admin Panel v2 Overview (Phases A–H)

| Area | Routes | Key Capabilities |
| --- | --- | --- |
| **Overview & Ops** | `/admin`, `/admin/analytics`, `/admin/health`, `/admin/cron`, `/admin/backups`, `/admin/webhooks` | Date-range KPIs, 6 Recharts visualizations, inline order approval, error logs, SMTP test, manual cron runs, DB backups, webhook retry queue |
| **Users, Plans & Billing** | `/admin/users`, `/admin/users/:id`, `/admin/subscriptions`, `/admin/plans`, `/admin/plan-orders`, `/admin/coupons`, `/admin/affiliates` | Filterable directory, plan assignment/extension/revoke, limit overrides, merchant impersonation banner, coupon engine, affiliate referrals/fraud flags/commissions/payouts |
| **Payments & Gateway** | `/admin/gateway`, `/admin/invoices`, `/admin/sms`, `/admin/blocked` | Dog-fooded platform gateway wallets/modes/test mode, HTML invoice receipts, global SMS/TrxID inspector, blocked TrxIDs |
| **Devices & Security** | `/admin/devices`, `/admin/releases`, `/admin/fraud`, `/admin/blocklist`, `/admin/roles`, `/admin/audit`, `/admin/login-history` | Device fleet monitor, APK release manager, fraud & risk feed (dismiss / block TrxID / block IP / suspend user), IP/CIDR/phone/email/domain/device blocklist, RBAC permission matrix, RFC 6238 TOTP 2FA with QR setup & backup codes, JSON-diff audit logs, enhanced login history |
| **Marketing & Support** | `/admin/seo`, `/admin/blogs`, `/admin/content`, `/admin/announcements`, `/admin/campaigns`, `/admin/notifications`, `/admin/tickets`, `/admin/live-chat`, `/admin/faqs`, `/admin/templates` | 14-tab SEO workspace, blog CRUD + live SEO score, public `/blog` & `/blog/:slug`, versioned bilingual CMS, topbar/popup announcements, multi-channel campaigns, push notifications, threaded tickets with internal notes & canned replies, floating live-chat config, FAQ/testimonials, 9 email templates with sandboxed HTML preview |
| **System** | `/admin/settings`, `/admin/parser` | 8-tab site settings (general, registration, SMTP, Telegram, legal, maintenance, feature flags, danger zone) and regex SMS parser rules |

### SEO & Prerender Strategy

PayNest uses a lightweight zero-dependency runtime `<SeoHead />` component (avoiding `react-helmet-async` peer conflicts with React 19) paired with backend Express bot-detection prerender middleware (`backend/src/middleware/seoPrerender.ts`). Crawlers requesting public routes receive server-injected `<title>`, meta description, canonical URL, OpenGraph/Twitter Card tags, and JSON-LD structured data. Dynamic `/sitemap.xml` and `/robots.txt` are served from the backend and managed in `/admin/seo`.

---

## 3. Backend Setup (`/backend`)

```bash
cd backend
cp .env.example .env   # Fill in JWT_SECRET, SEED_DEMO_PASSWORD, SEED_ADMIN_PASSWORD, CORS_ORIGIN, APP_PUBLIC_URL
npm install
npm run seed
npm run dev            # Development server on http://localhost:4000
```

Run backend unit tests:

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

## 4. Environment Variables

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

## 5. Android Companion App (`/android-app`)

Zero third-party dependencies, R8 full mode, resource shrinking, and vector-only launcher icon keep the signed release APK well under **500 KB**.

See [`android-app/BUILD.md`](./android-app/BUILD.md) for keystore generation (`./generate-keystore.sh`), `./gradlew assembleRelease`, SHA-256 verification, and Xiaomi/MIUI/Oppo/Vivo Autostart instructions.

---

## 6. Core API Endpoint Map (`/api/v1`)

| Group | Base Path | Auth |
| --- | --- | --- |
| Health & Auth | `/health`, `/auth/register`, `/auth/login`, `/auth/logout` | Public (blocklist-enforced) |
| Public Plans & Checkout | `/plans`, `/invoices`, `/invoices/:id`, `/invoices/:id/verify`, `/invoices/:id/cancel` | Public / `X-Brand-Key` |
| Public SEO | `/seo/*`, root `/sitemap.xml`, `/robots.txt` | Public |
| Android Device | `/device/config`, `/device/heartbeat`, `/device/sms` | HMAC Device Signature + Nonce |
| Merchant | `/brands`, `/billing/*` | HttpOnly Cookie + CSRF |
| Admin v2 (Phases A–G) | `/admin/*` (users, subscriptions, plans, orders, coupons, affiliates, gateway, invoices, analytics, health, devices, cron, backups, webhooks, seo, blogs, content, announcements, campaigns, templates, notifications, tickets, fraud, blocklist, roles, sessions, audit, login-history, security/2fa, security/policy, settings) | HttpOnly Cookie + RBAC `requirePermission` |

---

## 7. Production Deployment (VPS + Nginx + PM2)

1. Build frontend (`npm run build` at root) and serve `/dist` statically via Nginx.
2. Build backend (`cd backend && npm run build`) and run under PM2:
   ```bash
   pm2 start dist/server.js --name paynest-api
   pm2 save
   ```
3. Configure Nginx with HTTPS (Let's Encrypt / Certbot) to serve the SPA, proxy `/api/v1/`, `/sitemap.xml`, and `/robots.txt` to `http://127.0.0.1:4000`.
4. Back up `backend/data/paynest.sqlite` daily (also triggerable via `/admin/backups`).
5. Keep `JWT_SECRET`, `PAYNEST_KS_PASS`, and merchant Brand Keys out of Git.
