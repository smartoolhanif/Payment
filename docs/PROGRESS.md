# PayNest cPanel + PHP + MySQL + Dual APK — Progress

## Status
- **Current session:** Session 1 **COMPLETE** — ready for Session 2
- **Target domain:** `https://payment.hanifyt.shop`
- **PHP version target:** PHP 8.1+ (target 8.2) / MySQL 5.7+ or MariaDB 10.4+

## Session 1 — Done
- **Docs:** `docs/API_MAP.md`, `docs/PROGRESS.md`
- **Database & Config:**
  - `backend/database/schema.sql` (InnoDB, `utf8mb4_unicode_ci`, UTC `DATETIME`, `DECIMAL(12,2)`, `LONGTEXT` JSON, unique `(device_id, sms_hash)` & `(method, trx_id)`)
  - `backend/database/migrations/001_initial_schema.sql`
  - `backend/database/seeds/001_defaults.sql` (roles, permissions incl. `app.download_admin`, plans, parser rules & sender whitelists, affiliate/security/SEO defaults, 9 email templates, 11 `cron_jobs`, site settings — **no default admin password**)
  - `backend/.env.example`, `backend/config/app.php`, `backend/config/mail.php`, `backend/storage/.htaccess`, `backend/bootstrap.php`
- **PHP Core (`backend/app/Core/`):**
  - `Env.php`, `Db.php`, `Crypto.php`, `Logger.php`, `Validator.php`, `Request.php`, `Response.php`, `Router.php`, `Jwt.php`, `Csrf.php`, `RateLimiter.php`, `Mailer.php`
- **Middleware (`backend/app/Http/Middleware/`):**
  - `CorsMiddleware.php`, `AuthMiddleware.php`, `CsrfMiddleware.php`, `RateLimitMiddleware.php`, `BrandKeyMiddleware.php`, `DeviceSignedMiddleware.php`
- **Services (`backend/app/Services/`):**
  - `AuditService.php`, `SmsParser.php`, `WebhookDispatcher.php`, `MatchingEngine.php`
- **Controllers & Routes:**
  - `PublicController.php`, `AuthController.php`, `MerchantController.php`, `InvoiceController.php`, `SmsController.php`, `PayController.php`, `DeviceApiController.php`
  - `backend/routes/api.php`
- **Web Entry, Hosting, Installer, CLI & Tests:**
  - `public/api/index.php` (resolves private path via optional `.path.php`)
  - `public/.htaccess`, `public/.user.ini`
  - `public/install/index.php` (checks PHP/extensions/`mod_rewrite`, applies schema & seeds, creates super admin interactively, writes random `.env` secrets & `.path.php`, locks with `storage/installed.lock`, self-delete button)
  - `backend/cli/migrate.php`, `backend/cli/seed.php`, `backend/cli/create-admin.php`, `backend/cli/clear-cache.php`
  - `backend/tests/run.php` (16 SMS parser cases, 8 matching engine cases, device/webhook HMAC, JWT, SSRF guard)

## Pending
- **Session 2:** Billing/subscriptions/coupons/affiliates + entitlement middleware (`PLAN_LIMIT_REACHED`, `PLAN_EXPIRED`), Platform Gateway + `/admin-device/*`, `cron.php` scheduler + HTTP fallback, all Admin v2 APIs, SEO backend + PHP bot-render layer + dynamic `/sitemap.xml` & `/robots.txt`, App Releases (incl. authenticated admin APK download), extended `backend/tests/run.php`
- **Session 3:** Wire `src/services/api.ts` to live PHP API (`VITE_USE_MOCK=false`, `VITE_API_BASE=/api/v1`, sourcemaps off), dual-flavor Android Gradle project (`user` + `admin`) with keystore/build scripts + `release-apks/`, `scripts/build-and-package.sh/.bat`, `deploy/DEPLOY.md`, `README.md`, `.gitignore`, `scripts/smoke-test.php`, final acceptance checklist

## Decisions & Notes
- Zero Composer dependency required: hand-written PSR-4 autoloader maps `App\` -> `backend/app/`.
- Existing React frontend (`src/`) and Node prototype (`backend/src/`) were left untouched in Session 1.
- Auth uses HS256 JWT in `HttpOnly; Secure; SameSite=Lax` cookie (`paynest_access`, 15m) + opaque rotated refresh token (`paynest_refresh`, 7d, SHA-256 hashed in `refresh_tokens`) + double-submit `X-CSRF-Token` header on cookie state changes.
- Device HMAC canonical string: `METHOD\nPATH\nTIMESTAMP\nNONCE\nBODY` with `±300s` clock skew and 10-minute `request_nonces` replay protection.
- Webhook HMAC header: `X-Signature: sha256=<hmac(timestamp + "." + body, webhook_secret)>`, SSRF guard blocking private/loopback IPs, backoff `1m/5m/30m/2h/12h`.
- Note: `php` CLI is not installed in this container, so `php -l` and `php backend/tests/run.php` must be run on a PHP 8.1+/8.2 environment or cPanel host.
