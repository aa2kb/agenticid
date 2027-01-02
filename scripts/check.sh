#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
node --test 'scripts/*.test.ts' 'scripts/{console-files,console-server,paid-code,repo-root,workflows}/*.test.ts'
node scripts/paid-ui.ts
node scripts/check-root.ts
node scripts/check-workflows.ts
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run lint
pnpm test
pnpm run build:example
for part in . backend cli docs; do (cd "$part" && pnpm audit --prod --audit-level high); done
