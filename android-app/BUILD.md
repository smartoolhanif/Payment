# PayNest Verify — Android Companion App Build Guide

A minimal native Kotlin Android app (`com.paynest.verify`) built with **zero third-party dependencies** (no AndroidX, AppCompat, Material, Compose, OkHttp, Gson, or coroutines). With R8 full-mode minification, resource shrinking, and a vector-only launcher icon, the signed release APK stays well under **500 KB** (typically **~120–320 KB**).

---

## Prerequisites

- **JDK 17** (`java -version` and `keytool` available on `PATH`)
- **Android SDK** with Build-Tools and **Platform API 34** (`compileSdk 34`, `minSdk 23`)
- **Gradle 8.x** (or open `/android-app` in Android Studio to generate the wrapper `./gradlew`)

---

## 1. Configure Production URLs

Edit `/android-app/app/build.gradle` inside `defaultConfig`:

```gradle
buildConfigField "String", "DEFAULT_SERVER_URL", "\"https://api.yourdomain.com/api/v1\""
buildConfigField "String", "PRIVACY_URL", "\"https://yourdomain.com/privacy\""
```

HTTPS is strictly enforced (`android:usesCleartextTraffic="false"` in `AndroidManifest.xml`).

---

## 2. Generate Release Keystore

Run the helper script from `/android-app`:

```bash
chmod +x generate-keystore.sh
./generate-keystore.sh
```

This creates `app/release.keystore` (RSA 2048-bit, 10,000-day validity). Back it up securely and **never commit it to Git**.

---

## 3. Build Signed Release APK

Export the keystore credentials and run Gradle:

```bash
export PAYNEST_KEY_ALIAS="paynest"
export PAYNEST_KS_PASS="your-strong-keystore-password"

# Using Gradle wrapper (or `gradle assembleRelease` if installed globally)
./gradlew assembleRelease
```

Output APK location:

```text
app/build/outputs/apk/release/app-release.apk
```

Verify APK size and signature:

```bash
ls -lh app/build/outputs/apk/release/app-release.apk
apksigner verify --print-certs app/build/outputs/apk/release/app-release.apk
```

Compute SHA-256 checksum (enter this in **Admin → App Release** so merchants can verify downloads):

```bash
sha256sum app/build/outputs/apk/release/app-release.apk
```

---

## 4. Upload to PayNest Admin

1. Host the signed APK over HTTPS (e.g., `/downloads/paynest-verify-1.0.0.apk`).
2. Open **Admin → App Release** in the PayNest web dashboard.
3. Update `version`, `min_version`, `download_url`, `sha256`, `size_kb`, and changelog.
4. Merchants can download the latest APK directly from **Dashboard → Devices**.

---

## 5. Privacy & Security Guarantee

- **Whitelist-only SMS reading:** `SmsReceiver` checks every incoming SMS sender against the server-synced whitelist (defaults: `bKash, NAGAD, 16216, Upay`). Personal messages, OTP codes, and non-whitelisted senders are dropped locally and **never** stored or uploaded.
- **OS-level spoof protection:** `SmsReceiver` requires `android.permission.BROADCAST_SMS` so third-party apps cannot inject fake SMS broadcasts.
- **HMAC-SHA256 signing:** Every request includes `X-Device-Key`, `X-Timestamp`, `X-Nonce`, and `X-Signature` (`HMAC_SHA256(body + timestamp, secret)`).
- **Zero backups:** `android:allowBackup="false"` prevents credentials or queued SMS from leaving the device via cloud backups.
- **One-tap wipe:** The **Stop and delete data** button cancels all scheduled `JobScheduler` jobs, wipes SQLite queue/history, and clears `SharedPreferences`.

---

## 6. Device Setup & Troubleshooting

### Xiaomi / MIUI / Redmi / Poco
1. Open **Settings → Apps → Permissions → Autostart** and enable **PayNest Verify**.
2. Open **App Info → Battery saver** and select **No restrictions**.
3. Lock the app in the Recents screen (optional, helpful on aggressive ROMs).

### Oppo / Realme / Vivo / Samsung
- Disable battery optimization for **PayNest Verify** (use the **Battery & Autostart help** button inside the app).
- Allow **Background activity** / **Auto-launch** under App Battery settings.

### Dual SIM Phones
- `SmsReceiver` captures the `subscription` / `slot` extra when present (`0` = SIM 1, `1` = SIM 2) and sends `sim_slot` to the server.
- Confirm the SIM slot assigned in **Dashboard → Wallets** matches the SIM receiving payment SMS.

### Offline Queue Behavior
- Incoming matched SMS are hashed (`SHA-256`) and saved in a local SQLite queue (`paynest_queue.db`) before upload.
- Uploads trigger immediately via `JobScheduler` (`NETWORK_TYPE_ANY`), whenever connectivity returns (`NetworkCallback`), every 15 minutes periodically, and after phone reboot (`BOOT_COMPLETED`).
- Exponential backoff retries failed uploads until acknowledged by the server.

### Version Update Prompt
- If the server returns a `release.min_version` higher than the installed `BuildConfig.VERSION_NAME`, the status screen displays an update banner prompting the merchant to install the newest APK.
