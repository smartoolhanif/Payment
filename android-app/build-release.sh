#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
ROOT_DIR="$(cd .. && pwd)"
OUT_DIR="$ROOT_DIR/release-apks"
mkdir -p "$OUT_DIR"

if [ ! -f "app/release.keystore" ]; then
  echo "ERROR: app/release.keystore missing. Run ./generate-keystore.sh first." >&2
  exit 1
fi

: "${PAYNEST_KEY_ALIAS:=paynest}"
: "${PAYNEST_KS_PASS:?Set PAYNEST_KS_PASS before running}"
: "${PAYNEST_KEY_PASS:=$PAYNEST_KS_PASS}"
export PAYNEST_KEY_ALIAS PAYNEST_KS_PASS PAYNEST_KEY_PASS

GRADLE_BIN="./gradlew"
if [ ! -x "$GRADLE_BIN" ]; then
  GRADLE_BIN="gradle"
fi

echo "Building signed release APKs (user + admin)..."
"$GRADLE_BIN" assembleUserRelease assembleAdminRelease

cp app/build/outputs/apk/user/release/app-user-release.apk "$OUT_DIR/paynest-user-release.apk"
cp app/build/outputs/apk/admin/release/app-admin-release.apk "$OUT_DIR/paynest-admin-release.apk"

sha256sum "$OUT_DIR/paynest-user-release.apk" "$OUT_DIR/paynest-admin-release.apk" > "$OUT_DIR/SHA256SUMS.txt"
ls -lh "$OUT_DIR"/*.apk
echo "Done! Checksums saved to release-apks/SHA256SUMS.txt"
