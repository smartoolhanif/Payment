# PayNest Dual-Flavor Android Forwarder Build Guide

Minimal native Kotlin Android project with **zero third-party dependencies** (signed release APK stays well under **500 KB**).

## Product Flavors
| Flavor | Application ID | App Name | API Prefix | Distribution |
| --- | --- | --- | --- | --- |
| `user` | `com.paynest.verify` | PayNest Verify | `/api/v1/device` | Public (`public_html/downloads/`) |
| `admin` | `com.paynest.admin` | PayNest Admin | `/api/v1/admin-device` | Private (`paynest_private/storage/private_apks/`, requires `app.download_admin`) |

## Prerequisites
- **JDK 17** (`java`, `keytool`)
- **Android SDK** Platform API 34 (`compileSdk 34`, `minSdk 23`)
- **Gradle 8.x** (or open `android-app/` in Android Studio to generate `./gradlew`)

## 1. Generate Signing Keystore
```bash
cd android-app
./generate-keystore.sh     # Windows: generate-keystore.bat
```
Creates `app/release.keystore` (gitignored — back it up offline!).

## 2. Build Both Signed Release APKs
```bash
export PAYNEST_KEY_ALIAS="paynest"
export PAYNEST_KS_PASS="your-strong-password"
./build-release.sh         # Windows: build-release.bat
```
Outputs in `../release-apks/`:
- `paynest-user-release.apk`
- `paynest-admin-release.apk`
- `SHA256SUMS.txt`

## 3. Security & Signing Contract
- **Whitelist-only SMS reading:** `SmsReceiver` checks incoming senders against the server-synced whitelist (`bKash, 16247, NAGAD, 16167, 16216, ROCKET, Upay, 16268, BINANCE`). Personal messages and OTP codes are dropped locally.
- **Canonical HMAC-SHA256:** Every request after pairing includes `X-Device-Key`, `X-Timestamp`, `X-Nonce`, and `X-Signature` computed over:
  ```text
  METHOD\nPATH\nTIMESTAMP\nNONCE\nBODY
  ```
- **Offline SQLite queue:** Deduplicated via SHA-256 hash and flushed via `JobScheduler` with exponential backoff and `BOOT_COMPLETED` recovery.
- **HTTPS enforced:** `android:usesCleartextTraffic="false"` and `android:allowBackup="false"`.
- **One-tap wipe:** **Stop and Delete Data** cancels scheduled jobs and clears all prefs/SQLite rows.

## 4. Battery Optimization Tip
On Xiaomi/MIUI, Oppo, Realme, Vivo, and Samsung devices, tap **Battery & Autostart Help** inside the app and set battery restriction to **No restrictions** / enable **Autostart** so background SMS forwarding stays reliable.
