# PayNest cPanel + PHP + MySQL + Dual APK — Progress

## Status
- **All 3 sessions COMPLETE** — ready for PHP host testing, APK signing, and cPanel upload.
- **Target domain:** `https://payment.hanifyt.shop`
- **PHP target:** PHP 8.1+ (target 8.2) / MySQL 5.7+ or MariaDB 10.4+

## Session 1 — Done
- `docs/API_MAP.md`, `backend/database/schema.sql`, `backend/database/migrations/001_initial_schema.sql`, `backend/database/seeds/001_defaults.sql`
- `backend/.env.example`, `backend/config/{app,mail}.php`, `backend/storage/.htaccess`, `backend/bootstrap.php`
- PHP Core: `Env`, `Db`, `Crypto`, `Logger`, `Validator`, `Request`, `Response`, `Router`, `Jwt`, `Csrf`, `RateLimiter`, `Mailer`
- Middleware: `CorsMiddleware`, `AuthMiddleware`, `CsrfMiddleware`, `RateLimitMiddleware`, `BrandKeyMiddleware`, `DeviceSignedMiddleware`
- Services: `AuditService`, `SmsParser`, `WebhookDispatcher`, `MatchingEngine`
- Controllers: `PublicController`, `AuthController`, `MerchantController`, `InvoiceController`, `SmsController`, `PayController`, `DeviceApiController`
- Web/Hosting/CLI: `public/api/index.php`, `public/.htaccess`, `public/.user.ini`, `public/install/index.php`, `backend/cli/{migrate,seed,create-admin,clear-cache}.php`

## Session 2 — Done
- `EntitlementMiddleware` (`PLAN_EXPIRED`, `PLAN_LIMIT_REACHED`, grace period, overrides)
- `BillingController` (orders, coupons, credits, platform invoices, affiliates & payouts)
- `AdminDeviceApiController` (`/admin-device/{register,config,heartbeat,sms,summary}`)
- `CronService` (11 jobs incl. pure-PHP SQL backup dumper) + `backend/cron.php` (`flock`) + `CronController` (HTTP fallback w/ `X-Cron-Token`)
- `TotpService` (pure-PHP RFC 6238 TOTP 2FA)
- Admin v2 Controllers: `AdminCoreController`, `AdminBillingController`, `AdminSecurityController`, `AdminContentController`, `AdminAppReleaseController` (incl. private authenticated `GET /admin/app/download`)
- `SeoController` + `public/render.php` (crawler prerender + dynamic `/sitemap.xml` & `/robots.txt` via `.htaccess`)
- Complete `backend/routes/api.php` + extended `backend/tests/run.php`

## Session 3 — Done
- **Frontend API wiring:** Updated `src/services/api.ts` (`VITE_API_BASE` fallback, `X-CSRF-Token` double-submit header, transparent single 401 `/auth/refresh` retry, `paynest:auth-expired` & `paynest:plan-limit` events); disabled sourcemaps in `vite.config.ts`; hardened `.gitignore`.
- **Dual-flavor Android project (`android-app/`):**
  - `app/build.gradle` with `user` (`com.paynest.verify`) and `admin` (`com.paynest.admin`) flavors targeting `https://payment.hanifyt.shop/api/v1`
  - Zero-dependency Kotlin source: `ApiClient.kt` (exact PHP HMAC-SHA256 `METHOD\nPATH\nTIMESTAMP\nNONCE\nBODY`), `QueueDb.kt`, `SmsReceiver.kt`, `BootReceiver.kt`, `SyncJobService.kt`, `MainActivity.kt`
  - `generate-keystore.bat`, `build-release.sh`, `build-release.bat`, updated `BUILD.md`, `release-apks/README.md`
- **Packaging, Deploy & Smoke Test:**
  - `scripts/build-and-package.sh` & `scripts/build-and-package.bat` (builds Vite w/ `VITE_USE_MOCK=false`, outputs `dist-cpanel/public_html.zip` & `paynest_private.zip`, excludes Node prototype)
  - `scripts/smoke-test.php`
  - `deploy/DEPLOY.md`, updated `README.md`

## Final Acceptance Checklist
- [ ] Run `php -l` across `backend/` and `public/` on a PHP 8.1+/8.2 host *(PHP CLI absent in this container)*
- [ ] Run `php backend/tests/run.php` on a PHP 8.1+/8.2 host
- [ ] Run `android-app/generate-keystore.sh` + `build-release.sh` with JDK 17 + Android SDK
- [ ] Run `scripts/build-and-package.sh` to create `public_html.zip` and `paynest_private.zip`
- [ ] Upload to cPanel, run `/install/`, delete `/install/`, add single cron job
- [ ] Run `php scripts/smoke-test.php https://payment.hanifyt.shop`
- [x] Frontend `npm run build` and `tsc --noEmit` clean (0 errors)
- [x] No hardcoded default admin passwords, no sourcemaps, `.env`/backups/Admin APK kept outside `public_html/`
