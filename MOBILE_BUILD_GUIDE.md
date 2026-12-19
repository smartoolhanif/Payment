# PayNest Mobile-Only APK Build Guide (Phone Browser Only)

You do **NOT** need a computer, Android Studio, or terminal to build your signed PayNest APKs. Everything runs in the cloud using **GitHub Actions** from your phone's browser (Chrome / Safari).

> **বাংলা টিপস:** আপনার কম্পিউটার লাগবে না — শুধু ফোনের ব্রাউজার দিয়ে GitHub-এ লগইন করেই দুটি সাইনড APK (User ও Admin) বানিয়ে ডাউনলোড করতে পারবেন।

---

## Step 1: Create a Private GitHub Repository
1. Open [github.com](https://github.com) on your phone browser and sign in.
2. Tap **+** (top right) → **New repository**.
3. Give it a name (for example: `paynest-android`).
4. Select **Private** (**প্রাইভেট রাখুন — Public করবেন না!**).
5. Tap **Create repository**.

---

## Step 2: Upload Your Project (`android-app.zip` or files)
1. In your new repository, tap **uploading an existing file** (or **Add file → Upload files**).
2. Upload:
   - Either **`android-app.zip`** at the root of the repo (the workflow unzips it automatically if `android-app/` doesn't exist), **OR** the `android-app/` folder directly.
   - Make sure the `.github/workflows/` folder (with `generate-keystore.yml`, `build-release-apk.yml`, and `build-debug-apk.yml`) is uploaded as well.
3. Tap **Commit changes**.

> **বাংলা টিপস:** GitHub-এ ফাইল আপলোড করার সময় `.github` ফোল্ডারটি ফোনে লুকানো (hidden) থাকলে File Manager-এ "Show hidden files" চালু করে নিন। অথবা সরাসরি GitHub ওয়েব এডিটরে **Actions → New workflow → set up a workflow yourself** থেকে YAML ফাইলগুলো কপি-পেস্ট করে সেভ করতে পারেন।

---

## Step 3: Add Keystore Passwords as Secrets (First 2 Secrets)
1. Inside your repository, open **Settings → Secrets and variables → Actions**.
   *(On a phone screen, tap the **⋯** or scroll the tabs horizontally to find **Settings**.)*
2. Tap **New repository secret** and add:
   - **Name:** `KEYSTORE_PASSWORD` → **Secret:** a strong password (minimum **6 characters** — save it safely in a password manager!).
3. Tap **New repository secret** again and add:
   - **Name:** `KEY_PASSWORD` → **Secret:** same strong password (or another 6+ char password — save it safely!).

> **সতর্কতা:** এই পাসওয়ার্ডগুলো কখনো কাউকে বা কোনো চ্যাটে দেবেন না। এগুলো হারিয়ে গেলে ভবিষ্যতে অ্যাপ আপডেট করা যাবে না!

---

## Step 4: Generate Your Signing Keystore (Run Once Only!)
1. Tap the **Actions** tab in your repository.
2. Select **Generate Android Release Keystore** on the left (or dropdown on mobile).
3. Tap **Run workflow**:
   - `common_name`: `PayNest`
   - `organization`: `HanifYT`
   - `country`: `BD`
   - `validity_days`: `10000`
   - `key_alias`: `paynest`
4. Tap the green **Run workflow** button and wait ~1 minute until it turns green (✅).
5. Open the completed run → scroll to **Artifacts** → download **`keystore-backup`**.
6. Unzip `keystore-backup.zip` on your phone. You will see two files:
   - **`paynest-release.jks`** (your signing key — **back this up permanently** to private Google Drive / password manager!)
   - **`keystore.base64.txt`** (one long single-line text).
7. Open `keystore.base64.txt` in a text viewer/editor, **Select All → Copy** the entire text (no extra spaces).
8. Go back to **Settings → Secrets and variables → Actions → New repository secret**:
   - **Name:** `KEYSTORE_BASE64`
   - **Secret:** paste the copied text.
   - Tap **Add secret**.
9. **IMPORTANT SECURITY STEP:** Return to the workflow run under **Actions** and **DELETE the `keystore-backup` artifact** (tap the trash icon next to it).

> **বাংলা সতর্কতা:** `paynest-release.jks` ও পাসওয়ার্ডগুলো আজীবনের জন্য নিরাপদ জায়গায় রেখে দিন। এগুলো হারালে প্লে-স্টোর বা সরাসরি ইনস্টল করা পুরনো PayNest অ্যাপ কখনো আর আপডেট করা যাবে না।

---

## Step 5: Build & Download Signed Release APKs
1. Go to the **Actions** tab → **Build Signed Release APKs (User & Admin)**.
2. Tap **Run workflow**:
   - `version_name`: `1.0.0` (next update: `1.0.1`, `1.1.0`, etc.)
   - `version_code`: `1` (MUST increase every time: `2`, `3`, `4`...)
3. Tap **Run workflow** and wait ~3–6 minutes for the green checkmark (✅).
4. Once finished, go to your repository's **Releases** section (tap **Code** → scroll down to **Releases**).
5. Tap **`PayNest Android v1.0.0`** → download directly (no unzip needed!):
   - **`PayNestVerify-user-v1.0.0.apk`** → for merchant phones (also upload to cPanel `public_html/downloads/`).
   - **`PayNestAdmin-admin-v1.0.0.apk`** → private admin phone ONLY (upload to `paynest_private/storage/private_apks/` — **never** inside `public_html/`!).

*(Both APKs, `version.json` files, and `checksums.txt` are also auto-committed under `release-apks/` in the repo.)*

### Optional Quick Test Build (No Secrets Needed)
To test quickly without setting up a keystore yet, run **Actions → Build Debug APKs (Quick Test Only)** and download the `paynest-debug-apks` artifact.  
*Note: Uninstall the debug APK before installing a signed release APK later.*

---

## Step 6: Install the APK on Your Android Phone
1. Tap the downloaded `.apk` file in your browser **Downloads** list or **Files** app.
2. If Android blocks it, tap **Settings** on the popup → turn ON **Allow from this source** (*Install unknown apps*).
   - *বাংলা:* "Install unknown apps" চালু করতে **Allow from this source** সুইচটি অন করুন।
3. Go back and tap **Install** → **Open**.

### Android 13 / 14 / 15: Enable SMS Permission (Restricted Settings!)
Android 13+ blocks SMS permissions for sideloaded APKs until you manually allow **Restricted settings**:
1. Open phone **Settings → Apps → PayNest Verify** (or **PayNest Admin**).
2. Tap the **three-dot menu (⋮)** in the top-right corner.
3. Tap **Allow restricted settings** and confirm with your fingerprint / PIN.
4. Now tap **Permissions → SMS → Allow**.

> **বাংলা টিপস (Android 13+):** SMS পারমিশন ধূসর (greyed out) দেখালে ফোনের **Settings → Apps → PayNest Verify → উপরের ডানদিকের ৩ ডট (⋮) → Allow restricted settings** অন করুন, তারপর **Permissions → SMS → Allow** দিন।

### Keep Background Sync Alive
- Inside the app, tap **Battery & Autostart Help**.
- Set battery usage to **No restrictions / Unrestricted**.
- On **Xiaomi / Redmi / Poco / Oppo / Realme / Vivo**, also enable **Autostart** / **Auto-launch**.

---

## Troubleshooting Table

| Problem | Likely Cause | Fix |
| --- | --- | --- |
| **Workflow fails: "Missing secret KEYSTORE_BASE64"** | `KEYSTORE_BASE64` secret was not added yet | Complete Step 4 and paste the exact single-line text from `keystore.base64.txt` into `KEYSTORE_BASE64`. |
| **Workflow fails: "Missing secret KEYSTORE_PASSWORD / KEY_PASSWORD"** | Secret name typo or blank value | Check exact spelling in **Settings → Secrets → Actions** (must be ALL CAPS, min 6 characters). |
| **Workflow fails: "Could not find Android project root"** | `android-app.zip` or `android-app/` missing | Upload `android-app.zip` to the repo root (must contain `settings.gradle` and `app/build.gradle`). |
| **Build failed in Gradle / keystore decode** | Line breaks or missing characters pasted in `KEYSTORE_BASE64` | Re-copy the entire contents of `keystore.base64.txt` carefully and update `KEYSTORE_BASE64`. |
| **APK not installing ("App not installed")** | Old debug APK or different keystore already installed | Uninstall the previous PayNest app first, then install the new signed release APK. |
| **Parse error ("There was a problem parsing the package")** | Incomplete/corrupted download or Android < 6.0 (API 23) | Re-download the APK directly from **Releases** (ensure it finishes downloading) on Android 6.0+. |
| **SMS permission greyed out / blocked** | Android 13+ Restricted Settings protection | Open **Settings → Apps → PayNest Verify → ⋮ → Allow restricted settings**, then allow **SMS**. |
| **Workflow cannot commit `release-apks/` (403)** | GitHub Actions write permission blocked | Go to **Settings → Actions → General → Workflow permissions** and enable **Read and write permissions**. |
