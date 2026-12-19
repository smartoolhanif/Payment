#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

OUT_DIR="$ROOT_DIR/dist-cpanel"
PUBLIC_STAGE="$OUT_DIR/public_html"
PRIVATE_STAGE="$OUT_DIR/paynest_private"

rm -rf "$OUT_DIR"
mkdir -p "$PUBLIC_STAGE" "$PRIVATE_STAGE"

echo "[1/4] Building React frontend (VITE_USE_MOCK=false, VITE_API_BASE=/api/v1)..."
VITE_USE_MOCK=false VITE_API_BASE=/api/v1 npm run build

echo "[2/4] Staging public_html/..."
cp -R dist/. "$PUBLIC_STAGE/"
cp public/.htaccess "$PUBLIC_STAGE/.htaccess"
cp public/.user.ini "$PUBLIC_STAGE/.user.ini"
cp public/render.php "$PUBLIC_STAGE/render.php"
mkdir -p "$PUBLIC_STAGE/api" "$PUBLIC_STAGE/install" "$PUBLIC_STAGE/downloads"
cp public/api/index.php "$PUBLIC_STAGE/api/index.php"
cp public/install/index.php "$PUBLIC_STAGE/install/index.php"

if [ -f "$ROOT_DIR/release-apks/paynest-user-release.apk" ]; then
  cp "$ROOT_DIR/release-apks/paynest-user-release.apk" "$PUBLIC_STAGE/downloads/paynest-user-release.apk"
fi

echo "[3/4] Staging paynest_private/ (PHP backend only — excludes Node prototype)..."
cp backend/bootstrap.php "$PRIVATE_STAGE/"
cp backend/cron.php "$PRIVATE_STAGE/"
cp backend/.env.example "$PRIVATE_STAGE/.env.example"
cp -R backend/app "$PRIVATE_STAGE/app"
cp -R backend/config "$PRIVATE_STAGE/config"
cp -R backend/database "$PRIVATE_STAGE/database"
cp -R backend/routes "$PRIVATE_STAGE/routes"
cp -R backend/cli "$PRIVATE_STAGE/cli"
cp -R backend/tests "$PRIVATE_STAGE/tests"
mkdir -p "$PRIVATE_STAGE/storage/logs" "$PRIVATE_STAGE/storage/backups" "$PRIVATE_STAGE/storage/uploads" "$PRIVATE_STAGE/storage/cache" "$PRIVATE_STAGE/storage/private_apks"
cp backend/storage/.htaccess "$PRIVATE_STAGE/storage/.htaccess"

if [ -f "$ROOT_DIR/release-apks/paynest-admin-release.apk" ]; then
  cp "$ROOT_DIR/release-apks/paynest-admin-release.apk" "$PRIVATE_STAGE/storage/private_apks/paynest-admin-release.apk"
fi

echo "[4/4] Creating uploadable ZIP archives..."
(cd "$PUBLIC_STAGE" && zip -qr "$OUT_DIR/public_html.zip" .)
(cd "$PRIVATE_STAGE" && zip -qr "$OUT_DIR/paynest_private.zip" .)

ls -lh "$OUT_DIR"/*.zip
echo "Package complete in dist-cpanel/ (public_html.zip + paynest_private.zip)."
