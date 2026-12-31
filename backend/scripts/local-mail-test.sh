#!/usr/bin/env bash
# End to end on this machine : builds the Worker, runs it in workerd with a throwaway
# local D1 and R2, delivers a sample mail to its email handler and checks one D1 row and one R2 object.
set -euo pipefail
cd "$(dirname "$0")/.."

PORT="${PORT:-8797}"
STATE="$(mktemp -d)"
CONFIG=dist/ssr/wrangler.json
TO=test.sampletenant@mail.agenticid.cloud
SERVER=""
trap '[[ -n "$SERVER" ]] && kill "$SERVER" 2>/dev/null; rm -rf "$STATE"' EXIT

# A placeholder is enough: the email handler does not use Clerk.
VITE_CLERK_PUBLISHABLE_KEY="${VITE_CLERK_PUBLISHABLE_KEY:-pk_test_dml0ZXN0LmV4YW1wbGUuY29tJA}" pnpm exec vite build >"$STATE/build.log" 2>&1 ||
  { cat "$STATE/build.log"; exit 1; }

local_d1() { pnpm exec wrangler d1 execute DB --local --persist-to "$STATE" -c "$CONFIG" "$@"; }
for file in db/migrations/*.sql db/seeds/m0-test.sql; do local_d1 --file "$file" >"$STATE/d1.log" 2>&1 || { cat "$STATE/d1.log"; exit 1; }; done

pnpm exec wrangler dev -c "$CONFIG" --local --persist-to "$STATE" --ip 127.0.0.1 --port "$PORT" >"$STATE/dev.log" 2>&1 &
SERVER=$!
curl -fs --retry 30 --retry-connrefused --retry-delay 1 -o /dev/null "http://127.0.0.1:$PORT/__void/ready" || { cat "$STATE/dev.log"; exit 1; }

printf 'From: Sample <sample@example.com>\r\nTo: %s\r\nMessage-ID: <local-%s@example.com>\r\nSubject: Local test\r\n\r\nHello.\r\n' "$TO" "$$" >"$STATE/sample.eml"
deliver() { curl -s -X POST "http://127.0.0.1:$PORT/cdn-cgi/handler/email?from=sample@example.com&to=$1" --data-binary "@$STATE/sample.eml"; }

echo "deliver $TO: $(deliver "$TO")"
echo "deliver nobody.sampletenant@: $(deliver nobody.sampletenant@mail.agenticid.cloud)"

local_d1 --json --command "SELECT id, workspace_id, raw_key, size_bytes FROM messages" >"$STATE/rows.json"
read -r ROWS ID KEY < <(node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1]))[0].results; console.log(r.length, r[0]?.id ?? "-", r[0]?.raw_key ?? "-")' "$STATE/rows.json")
[[ "$ROWS" == 1 ]] || { echo "FAIL: $ROWS message rows"; cat "$STATE/dev.log"; exit 1; }
pnpm exec wrangler r2 object get "local-mail/$KEY" --local --persist-to "$STATE" -c "$CONFIG" --file "$STATE/stored.eml" >/dev/null 2>&1 ||
  { echo "FAIL: no object $KEY"; exit 1; }
cmp -s "$STATE/sample.eml" "$STATE/stored.eml" || { echo "FAIL: stored object differs from the delivered mail"; exit 1; }
OBJECTS=$(node -e '
  const fs = require("fs"), path = require("path"), { DatabaseSync } = require("node:sqlite");
  const dir = path.join(process.argv[1], "v3/r2/miniflare-R2BucketObject");
  let n = 0;
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".sqlite") && f !== "metadata.sqlite"))
    n += new DatabaseSync(path.join(dir, f), { readOnly: true }).prepare("SELECT count(*) AS n FROM _mf_objects").get().n;
  console.log(n);' "$STATE")
[[ "$OBJECTS" == 1 ]] || { echo "FAIL: $OBJECTS objects"; exit 1; }

echo "PASS: 1 message row ($ID), 1 R2 object ($KEY), same bytes"

# HTML-only mail: workerd's own HTMLRewriter (tests use a stand-in) must leave only the words.
printf 'From: sample@example.com\r\nMessage-ID: <html-%s@example.com>\r\nSubject: Html\r\nContent-Type: text/html\r\n\r\n<style>p{}</style><script>x()</script><p onclick="y()">Code <b>1234</b> &amp; done</p>\r\n' "$$" >"$STATE/sample.eml"
echo "deliver HTML mail: $(deliver "$TO")"
local_d1 --json --command "SELECT snippet FROM messages WHERE subject = 'Html'" >"$STATE/rows.json"
SNIPPET=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1]))[0].results[0]?.snippet ?? "-")' "$STATE/rows.json")
[[ "$SNIPPET" == "Code 1234 & done" ]] || { echo "FAIL: HTML snippet is '$SNIPPET'"; exit 1; }
echo "PASS: HTML mail indexed as its words only"
