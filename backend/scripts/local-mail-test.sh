#!/usr/bin/env bash
# Workerd and an isolated PostgreSQL database on the local test server.
# No external mail or remote storage. Only the generated database is removed.
set -euo pipefail
set +x
cd "$(dirname "$0")/.."

PORT="${PORT:-8797}"
STATE="$(mktemp -d)"
CONFIG=dist/ssr/wrangler.json
TO=test.sampletenant@mail.agenticid.cloud
SERVER=""
export HYPERDRIVE_ID=11111111111111111111111111111111
export MAIL_TEST_DB="mail_$(node -p 'crypto.randomUUID().replaceAll("-","")')"
local_pg() {
  node --input-type=module - "$@" <<'JS'
import pg from "pg";
import { readFileSync, readdirSync } from "node:fs";
const [mode, query] = process.argv.slice(2);
const url = new URL(process.env.TEST_POSTGRES_URL);
const name = process.env.MAIL_TEST_DB;
if (url.hostname !== "127.0.0.1" || url.search || url.hash ||
    !["postgres:", "postgresql:"].includes(url.protocol) || !/^mail_[0-9a-f]{32}$/.test(name))
  throw Error("Set TEST_POSTGRES_URL to a disposable local PostgreSQL 18 server");
if (mode === "seed" || mode === "query") url.pathname = "/" + name;
const client = new pg.Client({connectionString: url.href});
await client.connect();
try {
  if (mode === "create") await client.query("CREATE DATABASE " + name + " TEMPLATE template0");
  else if (mode === "cleanup") await client.query("DROP DATABASE " + name + " WITH (FORCE)");
  else if (mode === "seed") {
    const files = readdirSync("db/migrations").filter(f => f.endsWith(".sql")).sort().map(f => "db/migrations/" + f);
    for (const file of [...files, "db/seeds/m0-test.sql"]) await client.query(readFileSync(file, "utf8"));
    process.stdout.write(url.href);
  } else if (mode === "query") console.log(JSON.stringify((await client.query(query)).rows));
  else throw Error("unknown mode");
} finally {
  await client.end();
}
JS
}
cleanup() {
  if [[ -n "$SERVER" ]]; then kill "$SERVER" 2>/dev/null || true; wait "$SERVER" || true; fi
  if [[ -f "$STATE/created" ]]; then local_pg cleanup; fi
  rm -rf "$STATE"
}
trap cleanup EXIT

# A placeholder is enough: the email handler does not use Clerk.
VITE_CLERK_PUBLISHABLE_KEY="${VITE_CLERK_PUBLISHABLE_KEY:-pk_test_dml0ZXN0LmV4YW1wbGUuY29tJA}" pnpm exec vite build >"$STATE/build.log" 2>&1 ||
  { cat "$STATE/build.log"; exit 1; }

local_pg create
touch "$STATE/created"
CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=$(local_pg seed)
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE
pnpm exec wrangler dev -c "$CONFIG" --local --persist-to "$STATE" --ip 127.0.0.1 --port "$PORT" >"$STATE/dev.log" 2>&1 &
SERVER=$!
curl -fs --retry 30 --retry-connrefused --retry-delay 1 -o /dev/null "http://127.0.0.1:$PORT/__void/ready" || { echo "Worker check failed" >&2; exit 1; }

printf 'From: Sample <sample@example.com>\r\nTo: %s\r\nMessage-ID: <local-%s@example.com>\r\nSubject: Local test\r\n\r\nHello.\r\n' "$TO" "$$" >"$STATE/sample.eml"
deliver() { curl -s -X POST "http://127.0.0.1:$PORT/cdn-cgi/handler/email?from=sample@example.com&to=$1" --data-binary "@$STATE/sample.eml"; }

echo "deliver $TO: $(deliver "$TO")"
echo "deliver nobody.sampletenant@: $(deliver nobody.sampletenant@mail.agenticid.cloud)"

local_pg query "SELECT id, workspace_id, raw_key, size_bytes FROM messages" >"$STATE/rows.json"
read -r ROWS ID KEY < <(node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1])); console.log(r.length, r[0]?.id ?? "-", r[0]?.raw_key ?? "-")' "$STATE/rows.json")
[[ "$ROWS" == 1 ]] || { echo "FAIL: $ROWS message rows"; echo "Worker check failed" >&2; exit 1; }
bucket=$(node -p 'require("./dist/ssr/wrangler.json").r2_buckets.find(b => b.binding === "STORAGE").bucket_name')
pnpm exec wrangler r2 object get "$bucket/$KEY" --local --persist-to "$STATE" -c "$CONFIG" --file "$STATE/stored.eml" >/dev/null 2>&1 ||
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
local_pg query "SELECT snippet FROM messages WHERE subject = 'Html'" >"$STATE/rows.json"
SNIPPET=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1]))[0]?.snippet ?? "-")' "$STATE/rows.json")
[[ "$SNIPPET" == "Code 1234 & done" ]] || { echo "FAIL: HTML snippet is '$SNIPPET'"; exit 1; }
echo "PASS: HTML mail indexed as its words only"
