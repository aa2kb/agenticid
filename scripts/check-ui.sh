#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
status=0
if grep -rln "PLACEHOLDER-UI" pages src; then
  echo "Replace the placeholder UI above with ReUI / React Bits Pro blocks before deploying (kit README, \"UI\")." >&2
  status=1
fi
node scripts/check-ui/cli.ts || status=1
node scripts/distribution.mjs || status=1
exit $status
