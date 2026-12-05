#!/usr/bin/env bash
set -euo pipefail

RAW_DIRS=(
  "scam-dataset"
  "india-spam-sms"
  "ScamShield-IN"
  "hinglish-call-dataset"
  "sms+spam+collection"
  "uci-sms-spam"
  "scammer-conversation"
  "scam-dialogue"
)

if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "ERROR: Not inside a git repository."
  exit 1
fi

TRACKED=$(git ls-files)
FAILED=0

for dir in "${RAW_DIRS[@]}"; do
  if echo "$TRACKED" | grep -qE "^${dir}/"; then
    echo "FAIL: Raw dataset directory '$dir/' has tracked files!"
    FAILED=1
  fi
done

if echo "$TRACKED" | grep -E '(^|/)\.env($|\.)' | grep -qvE '\.env\.example$'; then
  echo "FAIL: A .env secret file is tracked!"
  FAILED=1
fi

if echo "$TRACKED" | grep -qE '\.(pkl|pickle)$'; then
  echo "FAIL: A .pkl/.pickle file is tracked!"
  FAILED=1
fi

if echo "$TRACKED" | grep -qE '(^|/)node_modules/'; then
  echo "FAIL: node_modules/ directory has tracked files!"
  FAILED=1
fi

if [ "$FAILED" -ne 0 ]; then
  exit 1
fi

echo "OK: Repository clean — no raw datasets, .env secrets, or .pkl files are tracked."
