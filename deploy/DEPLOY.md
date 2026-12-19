# PayNest cPanel Shared Hosting Deployment Guide

Target domain: **`https://payment.hanifyt.shop`**  
Stack: **React SPA (Vite static build) + PHP 8.1+ (target 8.2) + MySQL 5.7+ / MariaDB 10.4+ + 1 Cron Job + 2 Signed Android APKs**

---

## 1. Build Signed Android APKs (Optional before packaging)

On a machine with **JDK 17** and **Android SDK (API 34)**:

```bash
cd android-app
./generate-keystore.sh          # Windows: generate-keystore.bat
export PAYNEST_KEY_ALIAS="paynest"
export PAYNEST_KS_PASS="STRONG_PASSWORD"
./build-release.sh              # Windows: build-release.bat
```

This creates:
- `release-apks/paynest-user-release.apk` (public merchant forwarder)
- `release-apks/paynest-admin-release.apk` (private admin forwarder)
- `release-apks/SHA256SUMS.txt`

Back up `android-app/app/release.keystore` offline. **Never commit it to Git.**

---

## 2. Package for cPanel

Run from repository root:

```bash
./scripts/build-and-package.sh   # Windows: scripts\build-and-package.bat
```

This produces:
- **`dist-cpanel/public_html.zip`** — React SPA, `.htaccess`, `.user.ini`, `render.php`, `api/index.php`, `install/index.php`, and optional `downloads/paynest-user-release.apk`.
- **`dist-cpanel/paynest_private.zip`** — PHP backend (`app/`, `config/`, `database/`, `routes/`, `cli/`, `cron.php`, `storage/`, `tests/`) and optional `storage/private_apks/paynest-admin-release.apk`.

---

## 3. Upload & Extract in cPanel

1. In **cPanel → File Manager**, upload and extract **`paynest_private.zip`** into:
   ```text
   /home/CPANEL_USER/paynest_private/
   ```
   *(Outside `public_html/` so `.env`, backups, logs, and the Admin APK are never directly web-accessible.)*
2. Upload and extract **`public_html.zip`** into:
   ```text
   /home/CPANEL_USER/public_html/
   ```
3. In **cPanel → Select PHP Version**, select **PHP 8.2** (minimum 8.1) and verify these extensions are enabled:
   `pdo_mysql`, `mbstring`, `openssl`, `curl`, `json`, `ctype`, `fileinfo`, `gd`.
4. Ensure **AutoSSL / Let's Encrypt** is active on `payment.hanifyt.shop`.

---

## 4. Create MySQL Database

1. Open **cPanel → MySQL Databases**.
2. Create a database (e.g., `cpaneluser_paynest`).
3. Create a database user with a strong password.
4. Add the user to the database with **ALL PRIVILEGES**.

---

## 5. Run the Web Installer

1. Open `https://payment.hanifyt.shop/install/` in your browser.
2. Confirm all requirement chips are green.
3. Verify the **Private Backend Folder Path** (`/home/CPANEL_USER/paynest_private`).
4. Enter your MySQL credentials and create your **Super Admin** account (no default password exists).
5. Click **Install PayNest**.
6. Copy the generated **CRON_TOKEN** displayed on the success screen.
7. Click **Delete /install folder now** (or delete `public_html/install/` manually in File Manager).

---

## 6. Configure the Single cPanel Cron Job

Open **cPanel → Cron Jobs** and add **one** every-minute job:

```text
* * * * * /usr/local/bin/php /home/CPANEL_USER/paynest_private/cron.php >/dev/null 2>&1
```

This single scheduler runs all 11 background tasks according to their cadence (`expire_invoices`, `process_webhooks`, `process_emails`, `cleanup_security`, `device_offline_check`, `process_campaigns`, `expire_subscriptions`, `expiry_reminders`, `retention_cleanup`, `regenerate_sitemap`, `daily_backup`).

**HTTP Fallback** (if CLI cron is unavailable):
```bash
curl -fsS -X POST -H "X-Cron-Token: YOUR_CRON_TOKEN" https://payment.hanifyt.shop/api/v1/cron/run
```

---

## 7. Configure SMTP Mail

Edit `/home/CPANEL_USER/paynest_private/.env` and fill `MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASS`, `MAIL_ENCRYPTION` (`tls` or `ssl`), and `MAIL_FROM`. Test from **Admin → Email Templates**.

---

## 8. Post-Deploy Verification

From any machine with PHP CLI:

```bash
php backend/tests/run.php
php scripts/smoke-test.php https://payment.hanifyt.shop
```

Verify in browser:
- `https://payment.hanifyt.shop/api/v1/health` returns `{"status":"ok",...}`
- `https://payment.hanifyt.shop/sitemap.xml` and `/robots.txt` return dynamic content
- `https://payment.hanifyt.shop/.env` returns `403` or `404`
- `https://payment.hanifyt.shop/api/v1/admin/app/download` returns `401` when logged out
- Register/Login as Super Admin, configure **Platform Gateway Wallets**, create an **Admin Device** key, and pair the **Admin APK**.
- Register a test Merchant, create a **Brand**, **Wallet**, and **Device**, pair the **User APK**, and verify a live test SMS matches an invoice and fires the signed webhook.
