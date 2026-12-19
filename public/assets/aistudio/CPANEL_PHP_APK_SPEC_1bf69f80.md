# STACK & DEPLOYMENT SPEC — React + PHP + MySQL on cPanel, plus Release APKs (User + Admin)

> **Instruction to the AI (Google AI Studio):** This is a **standalone file**; you need no other spec. A React frontend for this product (a Bangladesh SMS-based auto payment verification platform: merchant dashboard, hosted payment page, admin panel, plans, SEO tools) **has already been built in this project**, with a mock/Node-style service layer in `src/services/api.ts`. **Do NOT rebuild or redesign the frontend.** First **audit the existing code** (pages, `src/services/api.ts`, TypeScript types, mock/seed data, routes) and treat it as the source of truth for features. Then **keep every feature, page, rule, endpoint and table that already exists**, but:
> - the **Node.js/Express/SQLite backend is replaced by a PHP + MySQL backend** (this file),
> - the **Android app becomes two release APKs** (User + Admin) with a signing keystore and build scripts (section 8),
> - the whole product must run on **shared cPanel hosting** at **https://payment.hanifyt.shop** in **production mode** with **one cron job**.
>
> Deliver complete files — no "...", no TODOs, no stubs. If output is too long, build in the phases in section 12 and continue when I say "continue".

---

## 1. TARGET STACK AND HOSTING CONSTRAINTS

| Layer | Choice |
|---|---|
| Frontend | React 18 + TypeScript + Vite + Tailwind (already built in this project) |
| Backend API | **PHP 8.1+ (target 8.2)**, no framework required; small custom MVC/router, PSR-4 autoload via a tiny hand-written autoloader (Composer optional, vendor folder must be committed/packaged if used) |
| Database | **MySQL 5.7+/8 or MariaDB 10.4+**, InnoDB, `utf8mb4_unicode_ci` |
| Hosting | **cPanel shared hosting** (no root, no SSH guaranteed, no Node daemon, no WebSockets, no Redis) |
| Domain | `payment.hanifyt.shop` (subdomain document root, AutoSSL/HTTPS) |
| Cron | **ONE** cPanel cron entry (every minute) that runs the internal scheduler |
| Android | Two native release APKs (User + Admin), built locally with Gradle |

Hosting rules the code must respect:
- Max execution time is often 30s and memory 128–256 MB → keep requests short, batch work in cron in small chunks (max ~50s per cron run).
- No background workers → every "queue" is a MySQL table processed by cron (webhook retries, emails, campaigns).
- Required PHP extensions only: `pdo_mysql`, `mbstring`, `openssl`, `curl`, `json`, `ctype`, `fileinfo`, `gd` (optional `intl`). Check them in the installer and show a clear pass/fail list.
- Use **PDO prepared statements only**. No raw string-built SQL with user input.
- Use `password_hash(PASSWORD_ARGON2ID)` with automatic fallback to `PASSWORD_BCRYPT` if Argon2 is unavailable.

---

## 2. FOLDER LAYOUT (project) AND HOW IT MAPS TO cPANEL

```
paynest/
├─ frontend/                  # React source
├─ backend/                   # PHP source (goes OUTSIDE the web root on the server)
│  ├─ app/
│  │  ├─ Core/        (Router, Request, Response, Container, Env, Db, Logger, Validator, Jwt, Csrf, RateLimiter, Mailer)
│  │  ├─ Http/        (Controllers/*, Middleware/*)
│  │  ├─ Services/    (MatchingEngine, SmsParser, WebhookDispatcher, SubscriptionService, PlatformBilling, SeoService, SitemapService, FraudService, ReportService, BackupService)
│  │  ├─ Models/ or Repositories/
│  │  └─ Jobs/        (one class per cron task)
│  ├─ config/         (app.php, mail.php — read from .env)
│  ├─ database/       (schema.sql, migrations/*.sql, seeds/*.sql)
│  ├─ storage/        (logs/, cache/, backups/, private_uploads/, apk_private/)  ← chmod 750, never web-accessible
│  ├─ cron.php        # the ONE cron entry point
│  ├─ cli/            (migrate.php, seed.php, create-admin.php, clear-cache.php)
│  └─ .env.example
├─ public/                    # becomes the subdomain document root
│  ├─ index.html + assets/    # React production build output
│  ├─ api/index.php           # front controller (bootstraps ../backend)
│  ├─ install/                # one-time web installer (self-locking)
│  ├─ downloads/              # public user APK + version.json
│  ├─ .htaccess
│  └─ .user.ini
├─ android-app/               # see section 8
├─ release-apks/              # NEW FOLDER with built APKs (section 8.5)
│  ├─ user/
│  └─ admin/
├─ scripts/                   # build-and-package.sh / .bat
└─ deploy/DEPLOY.md           # step-by-step cPanel guide (section 10)
```

**cPanel server layout the packaging script must produce:**
```
/home/CPANEL_USER/paynest_private/     ← backend/ contents (outside public_html), .env lives here
/home/CPANEL_USER/payment.hanifyt.shop/ (or public_html/payment/)  ← public/ contents (document root)
```
`public/api/index.php` locates the backend through a single path constant read from `public/api/.path.php` (written by the installer) with a sensible default of `../../paynest_private`.

---

## 3. BACKEND (PHP) REQUIREMENTS

### 3.1 Architecture
- Front controller `public/api/index.php` → `Router` with versioned routes `/api/v1/...`, route groups with middleware: `cors`, `rateLimit`, `authUser`, `authAdmin`, `permission:key`, `brandKey`, `deviceSigned`, `csrf`.
- JSON in/out, consistent error format `{ "error": { "code": "...", "message": "..." } }`, correct HTTP status codes.
- Pagination `?page=&per_page=`, sorting `?sort=`, filters as query params, CSV export endpoints.
- Config only from `.env` (parsed by own `Env` class; never exposed over HTTP).
- Auth: JWT (HS256, own implementation or vendored lib) in an **httpOnly, Secure, SameSite=Lax cookie** for the web app + refresh rotation; API-key auth (`X-Brand-Key`) for merchants' servers; HMAC-signed requests for devices.
- RBAC permissions loaded from DB and cached per request.
- Logger writes to `storage/logs/app-YYYY-MM-DD.log` (rotate/delete after N days).

### 3.2 Implement ALL modules of the existing project in PHP
**Step 0 (mandatory):** read the existing frontend and write `docs/API_MAP.md`, a table mapping **every function in `src/services/api.ts`** (and every page/action that needs data) to: HTTP method + route, PHP controller/method, request/response JSON shape (matching the existing TypeScript types exactly so the UI needs no changes), required permission, and the MySQL tables touched. Any feature the UI shows but the mock layer faked must become a real endpoint. Then implement the modules below.

Auth & users · brands · devices · wallets · invoices & hosted payment page APIs · payment links · SMS ingestion · **SMS parser (rules in DB, tested)** · **matching engine** · blocked TrxID · webhooks with HMAC signatures and retry table · plans/subscriptions/plan orders/coupons/affiliates · **platform gateway (system brand) + plan purchase flow** · notifications · tickets · blogs/pages/CMS/FAQ/announcements · campaigns & email templates · fraud center & blocklist · RBAC/admin users/audit logs/login history · analytics & reports · devices monitor/app releases · system health/backups · **SEO tools (all tabs)** · settings.

### 3.3 Matching engine (core rules + PHP safety)
**Core rules (implement exactly):**
1. Device uploads SMS (`sender`, `body`, `received_at`, `sim_slot`, `sms_hash`).
2. Sender whitelist per method, editable in admin (defaults: bKash -> `bKash`, Nagad -> `NAGAD`, Rocket -> `16216`, Upay -> `Upay`). Any other sender is stored as *Ignored* and never parsed.
3. Parser rules live in the DB (`parser_rules`: method, regex, group mapping, version, enabled), editable in admin; seed sensible defaults with tests. Extract `trx_id`, `amount`, `counterparty_number`, `balance`, `timestamp`.
4. De-duplicate: unique `sms_hash` per device; unique TrxID per method; a repeated TrxID is marked *Duplicate*; blocked TrxIDs are checked first.
5. Match against open invoices of the brand that owns that wallet: same method, exact amount, status pending, not expired, SMS `received_at` after invoice creation, and the customer-submitted TrxID equals the SMS TrxID (optionally the sender number too). An SMS that arrives before the customer submits stays *Unused* for up to 24h.
6. Success: invoice `completed`, SMS `Matched`, totals updated, webhook queued (HMAC-SHA256 `X-Signature: sha256=...` plus `X-Timestamp`; retries with backoff 1m/5m/30m/2h/12h; manual resend; delivery log). Wrong amount: invoice stays pending with reason `amount_mismatch` (admin/user can approve manually). Lock an invoice after 5 wrong TrxID attempts.
7. Plan purchases use the same engine through a hidden *system brand* owned by the admin; on completion the subscription activates automatically.

**PHP safety:**
- Wrap match + invoice completion + subscription activation in a **DB transaction** with `SELECT ... FOR UPDATE` on the invoice row to avoid double-completion races.
- Unique indexes: `UNIQUE(method, trx_id)` on completed/consumed TrxIDs, `UNIQUE(device_id, sms_hash)` on SMS.
- Device request signature: `X-Device-Key`, `X-Timestamp`, `X-Nonce`, `X-Signature = HMAC-SHA256(method + path + timestamp + nonce + body, device_secret)`; reject timestamp skew > 300s; store nonces in `request_nonces` (TTL 10 min, cleaned by cron) to stop replay.
- Never trust amount/status from the browser.

### 3.4 Database (MySQL)
- Provide `backend/database/schema.sql` containing **every table the existing project needs**: derive them from the existing TypeScript types and seed data; the expected core set is users, roles, permissions, role_permissions, plans, subscriptions, plan_history, plan_orders, platform_invoices, platform_wallets, coupons, coupon_redemptions, credits_ledger, affiliates, referrals, commissions, payout_requests, brands, devices, wallets, invoices, payment_links, sms_messages, parser_rules, blocked_trx, webhook_deliveries, notifications, tickets, ticket_messages, blogs, site_content, announcements, campaigns, email_templates, seo_pages, seo_settings, redirects, not_found_log, keywords, media, fraud flags, blocklist, audit_logs, login_history, app_releases, events (plus `rate_limits`, `request_nonces`, `cron_runs`, `jobs_failed`, `sessions`/`refresh_tokens`, `settings`, `migrations`), with proper types: money as `DECIMAL(12,2)`, timestamps in UTC (`DATETIME`), JSON columns as `JSON` (or `LONGTEXT` with validation for MariaDB), foreign keys with correct `ON DELETE` rules, and indexes on all lookup/filter columns (`trx_id`, `status`, `brand_id`, `user_id`, `created_at`, `expires_at`, `next_attempt_at`).
- A `migrations/` folder with numbered `.sql` files and `cli/migrate.php` that records applied migrations in the `migrations` table.
- Seed script: roles & permissions, default plans (Free/Trial, Monthly, Yearly), methods & sender whitelist, default parser rules, SEO defaults, email templates, FAQ, and **one super admin created interactively by the installer** (no hardcoded default password in production).
- Timezone: store UTC, display `Asia/Dhaka`.

### 3.5 Web installer (for hosts without SSH)
`public/install/` (PHP page, one-time):
1. Requirements check (PHP version, extensions, writable folders, `mod_rewrite`)
2. DB credentials form → test connection → run `schema.sql` + seeds
3. App settings (site URL, name, admin email/password, timezone, SMTP optional)
4. Generates `.env` (random `APP_KEY`, `JWT_SECRET`, `CRON_TOKEN`), writes `public/api/.path.php`
5. **Locks itself** by creating `storage/installed.lock` and refusing to run again; shows "Delete the /install folder now" warning and a button that tries to delete it.

---

## 4. CRON — ONE ENTRY ONLY

**The only cPanel cron job:**
```
* * * * * /usr/local/bin/php /home/CPANEL_USER/paynest_private/cron.php >> /home/CPANEL_USER/paynest_private/storage/logs/cron.log 2>&1
```
(Document the alternatives `/usr/bin/php`, `ea-php82` paths and how to find the right one in cPanel.)

`cron.php` is a **scheduler** that decides what to run this minute:
- Uses a lock (`GET_LOCK('paynest_cron', 0)` with lock-file fallback) so runs never overlap; exits immediately if locked.
- Hard runtime cap of ~50 seconds; each job processes items in small batches and resumes next minute.
- Records every run in `cron_runs` (job, started, finished, status, items processed, error text) — shown in **Admin → Cron Jobs** with a **Run now** button (runs the job through an authenticated admin endpoint).
- Jobs and cadence (config table, editable enable/disable in Admin):
  - every minute: expire pending invoices · process webhook retry queue · process outgoing email/notification queue · cleanup expired nonces/rate limits
  - every 5 min: device-offline check + alerts · campaign sender batches
  - hourly: expire subscriptions after grace period & enforce limits (disable extras, never delete) · refresh currency/stat caches
  - daily 02:00 Asia/Dhaka: expiry reminders (7/3/1 days) · SMS/log retention cleanup · sitemap regeneration · daily DB backup (SQL dump written with PHP, keep last N) · weekly report email (on configured weekday)
- **HTTP fallback** for hosts where cPanel cron is unavailable: `GET /api/v1/cron/run?token=CRON_TOKEN` (constant-time token check, IP/rate limited) so a free external pinger (cron-job.org) can trigger it. Same locking applies.

Important: SMS upload → matching → invoice completion → webhook dispatch attempt #1 happen **synchronously inside the SMS upload request** so payment verification never depends on cron. Cron only handles retries and housekeeping.

---

## 5. PRODUCTION MODE (mandatory)

**`.env` keys** (provide `.env.example` with comments):
```
APP_ENV=production
APP_DEBUG=false
APP_URL=https://payment.hanifyt.shop
APP_TIMEZONE=Asia/Dhaka
APP_KEY=            # random 32+ bytes (installer generates)
JWT_SECRET=         # random
CRON_TOKEN=         # random
DB_HOST=localhost
DB_PORT=3306
DB_NAME=
DB_USER=
DB_PASS=
MAIL_HOST= MAIL_PORT= MAIL_USER= MAIL_PASS= MAIL_ENCRYPTION=tls MAIL_FROM=
COOKIE_DOMAIN=payment.hanifyt.shop
CORS_ALLOWED_ORIGINS=https://payment.hanifyt.shop
LOG_LEVEL=warning
LOG_RETENTION_DAYS=30
```
Production behaviour:
- `display_errors=0`, `log_errors=1`, `error_reporting=E_ALL` logged to file; global exception/error handler returns a **generic** JSON error (never stack traces, SQL, or paths); debug details only when `APP_DEBUG=true`.
- Cookies: `Secure`, `HttpOnly`, `SameSite=Lax`; HSTS header; force HTTPS and a single canonical host via `.htaccess`.
- **`.htaccess` (public/)**: HTTPS redirect, SPA fallback (everything not a real file and not `/api`, `/downloads`, `/install` → `index.html`), `/api/*` → `api/index.php`, deny access to dotfiles, `.env`, `.sql`, `.log`, `.lock`, disable directory listing, gzip/brotli compression, long-cache headers for hashed assets and no-cache for `index.html`, security headers: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, and a sensible `Content-Security-Policy` that allows the app's own scripts/styles (document any needed relaxations).
- `.user.ini`: `display_errors=0`, `expose_php=0`, upload/post limits for APK/media (e.g. 8M), `max_execution_time=30`.
- Rate limiting (MySQL-backed) on login, register, forgot-password, invoice creation, TrxID submit, device endpoints; lockout after repeated failures; optional Turnstile/hCaptcha keys in settings.
- Frontend production build: `VITE_API_BASE=/api/v1`, sourcemaps off, hashed filenames, code-splitting per route, no console logs, no mock mode (`VITE_USE_MOCK=false`).
- **SEO without Node:** implement a PHP **bot-render layer** — for crawler user-agents and for public routes (`/`, `/plans`, `/docs`, `/blogs`, `/blog/:slug`, `/privacy`, `/terms`), serve server-rendered HTML with correct `<title>`, meta, Open Graph, canonical, hreflang, JSON-LD and the main text content from the DB/CMS; normal users get the React SPA. Also serve `/sitemap.xml` and `/robots.txt` dynamically from SEO settings.
- Disable the demo seed, the "simulate payment" button and mock data in production; installer must not create demo accounts unless the admin ticks "Install demo data" (default off).

---

## 6. FRONTEND ADJUSTMENTS

- Keep the existing pages and design unchanged; replace the mock layer so the app talks to the PHP API only through `src/services/api.ts`.
- Handle cookie-auth + CSRF token header, 401 → redirect to login, 403 → permission screen, `PLAN_LIMIT_REACHED` / `PLAN_EXPIRED` → upgrade prompt.
- Payment page polling every 3s with backoff; shows server-provided countdown (use server `expires_at`, not the client clock).
- Environment config via `import.meta.env`; brand constants remain in `src/config/brand.ts`.

---

## 7. SECURITY CHECKLIST (PHP specific)
- Prepared statements everywhere; output encoding; validate and sanitise all input server-side; strict types (`declare(strict_types=1)`)
- File uploads: allow-list MIME and extension, random filenames, store outside web root when private, image re-encode via GD
- Secrets never logged; mask TrxIDs and phone numbers in logs
- CSRF token for cookie-authenticated state-changing requests; SameSite + origin check
- Constant-time comparisons for tokens/signatures (`hash_equals`)
- Admin area: optional TOTP 2FA, IP allow-list option, session list/revoke
- Backups and logs live outside the web root; `storage/` has a deny-all `.htaccess` as defence in depth

---

## 8. ANDROID: TWO RELEASE APKs (USER + ADMIN) WITH KEYSTORE

> Note for the AI: you cannot output a compiled binary. Output the **complete Gradle project, signing setup and build scripts** so that running one command on a developer's PC produces both signed release APKs. Be explicit about this in `android-app/BUILD.md`.

### 8.1 One Gradle project, two product flavors
- `flavorDimensions "role"`; flavors `user` and `admin`
- `user` → `applicationId "shop.hanifyt.paynest.verify"`, app name **"PayNest Verify"**, blue launcher icon (vector)
- `admin` → `applicationId "shop.hanifyt.paynest.admin"`, app name **"PayNest Admin"**, purple/pink launcher icon (vector), so both can be installed on the same phone
- `BuildConfig.API_BASE = "https://payment.hanifyt.shop/api/v1"` (configurable in `gradle.properties`), `BuildConfig.ROLE`
- Shared code in `src/main`, role-specific code in `src/user` and `src/admin`

### 8.2 Behaviour
**User APK (merchant device):** screens: (1) *Setup*: paste the **Device Key**, **Active** button, status line (connected / last upload / queued count); (2) *Status*: ON/OFF toggle, counters (sent / queued / failed), last 20 SMS (masked), **Send test**, **Battery & Autostart help** (deep link to battery optimisation settings, Xiaomi autostart guide). Behaviour: `RECEIVE_SMS` permission and a high-priority `SMS_RECEIVED` receiver; **filter on the device**: only SMS from the sender whitelist fetched from `/device/config` are uploaded and everything else never leaves the phone (say this clearly in the app); handle multi-part SMS and dual SIM (`sim_slot`); local SQLite queue; signed upload (signature scheme in section 3.3); retry with exponential backoff; flush the queue on network change and on `BOOT_COMPLETED`; heartbeat every 15 min (battery %, app version, queue size); first-run consent screen explaining exactly what is read and sent, with a link to the privacy policy; a 'Stop and delete data' button; update prompt based on `min_app_version`. Endpoints: `POST /device/register`, `POST /device/heartbeat`, `POST /device/sms`, `GET /device/config`.

**Admin APK (platform owner's device):** same SMS engine, but registered to the **system brand** through `/admin-device/*` endpoints and an **Admin Device Key** created in *Admin → Platform Gateway → Devices*. Extra tiny screens: today's platform payments (count/amount), pending plan orders count, device status, last SMS processed. Admin login is **not** required in the app (device key only), but the key can be rotated/disabled from the admin panel. Never include any admin credentials in the APK.

### 8.3 Size & quality rules (target ≤ 500 KB per APK)
Native Kotlin/Java, `minSdk 23`, `targetSdk 34`; **no** Compose, AppCompat, Material, ConstraintLayout, Retrofit/OkHttp, Gson/Moshi, Glide, Firebase, WorkManager, Room, coroutines. Use `HttpsURLConnection`, `org.json`, `SQLiteOpenHelper`, `BroadcastReceiver`, `ConnectivityManager.NetworkCallback`, `AlarmManager`/`JobScheduler`. Release build: `minifyEnabled true`, `shrinkResources true`, R8 full mode, vector drawables only, `resConfigs "en"`, `debuggable false`, `android:allowBackup="false"`, `usesCleartextTraffic="false"` with a `network_security_config` that only trusts system CAs for `payment.hanifyt.shop`.

### 8.4 Keystore & signing (scripts required)
- `android-app/scripts/generate-keystore.sh` and `.bat`: runs `keytool -genkeypair -v -keystore paynest-release.jks -alias paynest -keyalg RSA -keysize 4096 -validity 10000` and **prompts** for passwords and certificate details (never hardcode passwords); writes `android-app/keystore.properties` (storeFile, storePassword, keyAlias, keyPassword)
- `keystore.properties` and `*.jks` are in `.gitignore`; `build.gradle` reads them and fails with a clear message if missing
- Both flavors are signed with the same keystore (v1+v2+v3 signing enabled)
- `BUILD.md` must warn in bold: **back up the keystore and passwords somewhere safe; if lost, existing installs can never be updated; never upload the keystore anywhere public**

### 8.5 Build script and the NEW OUTPUT FOLDER
`android-app/scripts/build-release.sh` and `.bat` must:
1. Run `./gradlew clean assembleUserRelease assembleAdminRelease`
2. Verify signatures with `apksigner verify --print-certs`
3. Create the **new folder `release-apks/`** at project root with this structure:
```
release-apks/
├─ user/
│  ├─ PayNestVerify-user-v{VERSION}.apk
│  ├─ PayNestVerify-user-latest.apk
│  └─ version.json     { "version", "versionCode", "sizeBytes", "sha256", "builtAt", "changelog", "minSupportedVersionCode" }
├─ admin/
│  ├─ PayNestAdmin-admin-v{VERSION}.apk
│  ├─ PayNestAdmin-admin-latest.apk
│  └─ version.json
└─ checksums.txt       (SHA-256 of every APK) 
```
4. Print final sizes and warn if any APK exceeds 500 KB
5. Copy `user/` files to `public/downloads/user/` (publicly downloadable) and `admin/` files to `backend/storage/apk_private/admin/` (**not** public)

### 8.6 Serving the APKs
- **User APK:** public at `https://payment.hanifyt.shop/downloads/user/PayNestVerify-user-latest.apk`, shown on the merchant **Devices** page with version/size/date/SHA-256 read from `version.json` / `app_releases`.
- **Admin APK:** must **not** be publicly downloadable. Serve it only through `GET /api/v1/admin/app/download` after admin authentication (+ permission `app.download_admin`), streamed by PHP from `storage/apk_private/`, with an audit-log entry. The Admin → App Releases page lists both APK tracks, lets the admin upload a new APK per role (validates it is an APK, stores it, computes SHA-256, updates `app_releases`), set changelog, mandatory-update flag and min supported version, and the apps read `/device/config` / `/admin-device/config` to prompt for updates.
- Add `public/downloads/.htaccess` with correct MIME type `application/vnd.android.package-archive` and `Content-Disposition: attachment`.

---

## 9. TESTS
- PHPUnit-free lightweight test runner `backend/tests/run.php` covering: SMS parser (all four methods, ≥15 cases incl. spoofed sender, wrong amount, duplicate TrxID, expired invoice, out-of-order SMS), matching engine transactions, signature verification, plan-limit enforcement, subscription expiry/downgrade, coupon validation, webhook HMAC, sitemap/robots output
- `scripts/smoke-test.php` that hits key endpoints on a fresh install and prints pass/fail

---

## 10. DEPLOY GUIDE (`deploy/DEPLOY.md`, step-by-step for non-developers, in simple English with Bangla hints)
1. cPanel → **Domains/Subdomains**: create `payment.hanifyt.shop` and note its document root; enable **AutoSSL** and force HTTPS
2. cPanel → **Select PHP Version**: choose 8.2, enable required extensions
3. cPanel → **MySQL Databases**: create DB + user, grant ALL privileges
4. Run `scripts/build-and-package.sh` (or `.bat`) → produces `deploy/payment-hanifyt-shop.zip` (public part) and `deploy/paynest_private.zip` (backend part) with the exact folder structure
5. Upload and extract through **File Manager**; set permissions (`storage/` 750, `.env` 640)
6. Open `https://payment.hanifyt.shop/install` → complete the wizard → delete `/install`
7. cPanel → **Cron Jobs**: add the single cron line from section 4; confirm in **Admin → Cron Jobs** that runs appear
8. Admin → Settings: SMTP, support links; Admin → Platform Gateway: add wallets and the admin device key
9. Build APKs (section 8), upload them in **Admin → App Releases**
10. Final production checklist, backup restore test, and troubleshooting table (500 errors, rewrite not working, cron not firing, wrong PHP path, SMTP failures, CORS/cookie issues)

`scripts/build-and-package.sh/.bat` steps: install frontend deps → `npm run build` → copy `dist/` into `public/` → copy `public/` and `backend/` into `deploy/` with `.env.example` only (never include a real `.env`) → zip both.

---

## 11. FINAL FILE TREE TO DELIVER
Frontend source · backend PHP source · `public/` with `.htaccess`, `.user.ini`, `api/index.php`, `install/` · `database/schema.sql` + migrations + seeds · `cron.php` · `android-app/` (Gradle project, scripts, BUILD.md) · empty `release-apks/` with `.gitkeep` and a README explaining the layout · `scripts/` · `deploy/DEPLOY.md` · `README.md` · `.gitignore` (excluding `.env`, `*.jks`, `keystore.properties`, `node_modules`, `vendor` if not packaged, `storage/*`).

## 12. BUILD PLAN: EXACTLY 3 SESSIONS (token-saving mode)

The React frontend already exists: do not rebuild it. The work is split into **3 sessions**. The user will start each session by sending one short message ("Start session N" or "continue"). **Do only the current session, then stop.**

### 12.1 Token-saving rules (apply in every session)
- Output **code only**, file by file, each file written **once** and in **full** (no "...", no TODOs). No long explanations, no summaries of what you are about to do, no repeating the spec back.
- **Never re-print unchanged files.** For small changes to an existing file, output only the changed file (or a minimal patch if the tool supports it), never the whole project again.
- Do not generate demo data, extra docs or example code beyond what the session lists. Keep comments short.
- Keep a file `docs/PROGRESS.md` and update it at the end of every session: sections *Done* (file list), *Pending* (what remains), *Decisions* (anything that later sessions must know, such as route names, table names, env keys). **At the start of every session read `docs/PROGRESS.md` and `docs/API_MAP.md` first** instead of re-reading all code.
- If your output gets cut off in the middle of a session, the user will say "continue": resume from the last completely written file (check `docs/PROGRESS.md`), do not restart.
- End each session with exactly one line: `SESSION N COMPLETE. Say "start session N+1".` (for session 3: `ALL SESSIONS COMPLETE.`)

### 12.2 SESSION 1: Foundation + merchant core (old Phases 1 and 2)
1. **Audit** the existing frontend and write `docs/API_MAP.md` (section 3.2, Step 0) and an initial `docs/PROGRESS.md`
2. `database/schema.sql` (all tables), migrations runner, seeds (roles/permissions, default plans, methods and sender whitelist, default parser rules, SEO defaults, email templates)
3. PHP core: `Env`, `Db` (PDO), `Router`, `Request`/`Response`, error handler (production-safe), `Logger`, `Validator`, `Jwt`, `Csrf`, `RateLimiter`, `Mailer`, RBAC middleware
4. `public/api/index.php`, `public/.htaccess`, `public/.user.ini`, `.env.example`, `cli/migrate.php`, `cli/seed.php`, `cli/create-admin.php`, **web installer** (`public/install/`)
5. Auth (register, login, logout, refresh, forgot/reset password, email verify, profile, sessions)
6. Merchant APIs: brands, devices (including device registration/config/heartbeat), wallets, invoices, hosted-payment-page APIs, payment links, blocked TrxID, SMS inbox, SMS Tester
7. **SMS parser + matching engine + webhook dispatcher (first attempt)**, device request signature verification, and `backend/tests/run.php` with the parser/matching tests from section 9
8. Update `docs/PROGRESS.md`

### 12.3 SESSION 2: Billing, cron, admin and SEO backend (old Phases 3, 4 and 5)
1. Plans, subscriptions, plan orders, coupons, affiliates, credits, **entitlement middleware** (`PLAN_LIMIT_REACHED`, `PLAN_EXPIRED`)
2. **Platform gateway** (system brand, admin wallets and devices, `/admin-device/*` endpoints, plan purchase flow, platform invoices and receipts)
3. **`cron.php` scheduler with all jobs** from section 4, lock handling, `cron_runs` logging, HTTP fallback endpoint
4. Admin APIs: dashboard, users (with plan columns and filters, assign/extend/revoke plan, impersonate), subscriptions, analytics and reports, devices monitor, webhook monitor, system health, backups, fraud center, blocklist, roles/admin users, audit logs, login history, tickets, notifications, announcements, campaigns, email templates, settings
5. **SEO backend**: SEO settings/pages/score checker, sitemap, robots, redirects, 404 monitor, keywords, media, blogs and CMS endpoints, the PHP **bot-render layer** with JSON-LD, dynamic `/sitemap.xml` and `/robots.txt`
6. App releases endpoints (public user APK info, **authenticated admin APK download**)
7. Extend `backend/tests/run.php` (subscriptions, limits, coupons, webhook HMAC, sitemap output) and update `docs/PROGRESS.md`

### 12.4 SESSION 3: Frontend wiring, Android, packaging (old Phases 6, 7 and 8)
1. **Frontend wiring**: swap `src/services/api.ts` from mock to the real PHP API following `docs/API_MAP.md` (cookie auth, CSRF header, 401/403 handling, plan-limit prompts, server-time countdown); production env (`VITE_USE_MOCK=false`, `VITE_API_BASE=/api/v1`, no sourcemaps); fix any type or shape mismatches with minimal edits. Do not redesign any page
2. **Android project**: one Gradle project, flavors `user` and `admin`, both apps, signing config reading `keystore.properties`, R8/shrink settings, network security config, `generate-keystore.sh/.bat`, `build-release.sh/.bat`, `BUILD.md`, and the `release-apks/` folder structure with its README (section 8)
3. **Packaging and deploy**: `scripts/build-and-package.sh/.bat`, `deploy/DEPLOY.md`, `README.md`, `.gitignore`, `scripts/smoke-test.php`
4. Run through the acceptance checklist (section 13) and list any item that could not be verified in `docs/PROGRESS.md` under *Known gaps*

## 13. ACCEPTANCE CHECKLIST
- [ ] Fresh cPanel upload + installer produces a working site at `https://payment.hanifyt.shop` with no SSH
- [ ] Exactly one cron entry keeps everything running; Admin → Cron Jobs shows regular successful runs
- [ ] `APP_ENV=production`, no errors/paths/stack traces visible to visitors, HTTPS enforced, `.env`/logs/backups not downloadable
- [ ] A test SMS upload completes a matching invoice, fires the webhook and activates a purchased plan
- [ ] `build-release` creates **signed** `user` and `admin` APKs in the new `release-apks/` folder with checksums; each ≤ 500 KB (warn otherwise)
- [ ] User APK downloadable from the merchant Devices page; Admin APK downloadable **only** by an authenticated admin
- [ ] Keystore is never committed or packaged into the web deploy zip
- [ ] Every admin page that exists in the current frontend works against MySQL with real data
- [ ] `npm run build` has zero TypeScript errors; `php -l` passes on every PHP file; `tests/run.php` passes
