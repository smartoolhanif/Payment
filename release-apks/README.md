# Release APKs

Built signed APKs are placed here by `android-app/build-release.sh` (or `.bat`):

- **`paynest-user-release.apk`** (`com.paynest.verify`) — **Public merchant app.** Upload to `public_html/downloads/` and register under **Admin → App Releases** (`track: user`).
- **`paynest-admin-release.apk`** (`com.paynest.admin`) — **Private admin app.** Upload to `paynest_private/storage/private_apks/` (**NEVER** inside `public_html`). Download only via authenticated `GET /api/v1/admin/app/download` (`app.download_admin` permission).

Note: Compiled `.apk` binaries are gitignored and must be built with JDK 17 + Android SDK (see `android-app/BUILD.md`).
