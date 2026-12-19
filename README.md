# PayNest — Automated MFS SMS Payment Verification Gateway

Bangladesh SMS-based automated payment verification SaaS for **bKash, Nagad, Rocket, Upay, and Binance Pay** — packaged for **cPanel shared hosting** (`https://payment.hanifyt.shop`).

## Stack
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4 (`src/`)
- **Backend:** Dependency-free **PHP 8.1+ (target 8.2)** + **MySQL 5.7+ / MariaDB 10.4+** (`backend/`)
- **Scheduler:** Single every-minute cPanel cron (`backend/cron.php`) + HTTP token fallback (`/api/v1/cron/run`)
- **Android Forwarders:** Zero-dependency dual-flavor Kotlin project (`android-app/` → `user` + `admin` APKs)

## Quick Start — Local Frontend Preview (Mock Mode)
```bash
npm install
npm run dev
```
By default `VITE_USE_MOCK=true` runs standalone with seeded localStorage demo data. Production cPanel builds automatically compile with `VITE_USE_MOCK=false` and `VITE_API_BASE=/api/v1` (sourcemaps off).

## Key Directories
| Path | Purpose |
| --- | --- |
| `src/` | Existing React frontend (landing, hosted checkout, merchant dashboard, admin v2) |
| `backend/app/` | PHP 8.1+ core, middleware, services (SMS parser, matcher, webhooks, cron, TOTP), controllers |
| `backend/database/` | MySQL `schema.sql`, migrations, default seeds (no default admin password) |
| `backend/cli/` | `migrate.php`, `seed.php`, `create-admin.php`, `clear-cache.php` |
| `backend/tests/run.php` | PHPUnit-free unit test suite (parser, matcher, HMAC, JWT, SSRF, entitlements, coupons, TOTP, SQL backup, bot UA) |
| `public/` | `.htaccess`, `.user.ini`, `api/index.php`, `render.php` (SEO crawler renderer), `install/index.php` |
| `android-app/` | Dual-flavor (`user` + `admin`) Kotlin SMS forwarder + keystore & release build scripts |
| `scripts/` | `build-and-package.sh/.bat` + `smoke-test.php` |
| `deploy/DEPLOY.md` | Step-by-step cPanel upload, MySQL, installer, cron, and verification guide |
| `docs/` | `API_MAP.md` and `PROGRESS.md` |

## Testing & Packaging
```bash
# PHP test suite (run on PHP 8.1+ host)
php backend/tests/run.php

# Build signed User & Admin APKs (requires JDK 17 + Android SDK)
cd android-app && ./generate-keystore.sh && ./build-release.sh

# Build uploadable cPanel archives (dist-cpanel/public_html.zip + paynest_private.zip)
./scripts/build-and-package.sh

# Verify live deployment
php scripts/smoke-test.php https://payment.hanifyt.shop
```

See **`deploy/DEPLOY.md`** for full cPanel deployment instructions.
