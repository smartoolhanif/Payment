#!/usr/bin/env bash
set -euo pipefail

# Generates a release signing keystore for PayNest Verify.
# Keep app/release.keystore and your password OUTSIDE version control.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUT_FILE="${SCRIPT_DIR}/app/release.keystore"
KEY_ALIAS="${PAYNEST_KEY_ALIAS:-paynest}"

if [[ -f "${OUT_FILE}" ]]; then
  echo "Keystore already exists at: ${OUT_FILE}"
  echo "Remove it manually only if you intentionally want to create a new signing identity."
  exit 1
fi

if ! command -v keytool >/dev/null 2>&1; then
  echo "Error: keytool not found. Install JDK 17+ and ensure JAVA_HOME/bin is on PATH."
  exit 1
fi

echo "Generating release keystore at ${OUT_FILE} (alias: ${KEY_ALIAS})..."
keytool -genkeypair \
  -v \
  -keystore "${OUT_FILE}" \
  -alias "${KEY_ALIAS}" \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000

echo ""
echo "Done! Next steps:"
echo "  export PAYNEST_KEY_ALIAS=\"${KEY_ALIAS}\""
echo "  export PAYNEST_KS_PASS=\"<your-keystore-password>\""
echo "  ./gradlew assembleRelease"
echo ""
echo "Important: Never commit app/release.keystore to Git."
