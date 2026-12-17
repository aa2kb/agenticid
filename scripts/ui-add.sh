#!/usr/bin/env bash
# Restore an approved free base item from its registry. Review new versions before updating distribution.json.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "${1:-}" != "--" ]] || shift
registry=(pnpm exec shadcn)
cli="$("${registry[@]}" --version)"
before="$(mktemp)" log="$(mktemp)" view="$(mktemp)"
trap 'rm -f "$before" "$log" "$view"' EXIT
for arg in "$@"; do
  [[ "$arg" == -* ]] && { echo "ui:add takes item names only ($arg)" >&2; exit 1; }
  [[ "${arg#reui-base/}" =~ ^[a-z0-9-]+$ ]] || exit 1
  name="${arg#reui-base/}"
  case "$name" in @*) item="$name" ;; */*) echo "Not an approved item: $arg" >&2; exit 1 ;; *) item="reui-base/$name" ;; esac
  "${registry[@]}" view "$name" >"$view"
  revision="$(shasum -a 256 "$view" | cut -d' ' -f1)"
  node scripts/check-ui/register.ts snapshot "$before"
  "${registry[@]}" add --overwrite --yes "$name" 2>&1 | tee "$log"
  node scripts/check-ui/register.ts record "$before" "$log" "$item" "$revision" "$cli"
done
node scripts/check-ui/cli.ts
node scripts/distribution.mjs
