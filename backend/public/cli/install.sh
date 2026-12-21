#!/bin/sh
# Installs the AgenticID command line: one file, checked against its published SHA-256.
#   curl -fsSL https://agenticid.cloud/cli/install.sh | sh
# The old address, https://agenticid.cloud/install.sh, serves this same file (backend/routes/install.sh.ts).
# AGENTICID_INSTALL_DIR chooses the folder (default ~/.local/bin); AGENTICID_SITE the download address.
set -eu

site="${AGENTICID_SITE:-https://agenticid.cloud}"
dir="${AGENTICID_INSTALL_DIR:-$HOME/.local/bin}"

fail() { echo "agenticid install: $1" >&2; exit 1; }

command -v node >/dev/null 2>&1 || fail "Node.js 24 or newer is needed (https://nodejs.org)"
major="$(node -p 'process.versions.node.split(".")[0]')"
[ "$major" -ge 24 ] || fail "Node.js 24 or newer is needed (found $(node -v))"
command -v curl >/dev/null 2>&1 || fail "curl is needed"

if command -v sha256sum >/dev/null 2>&1; then
  hash() { sha256sum "$1" | cut -d' ' -f1; }
elif command -v shasum >/dev/null 2>&1; then
  hash() { shasum -a 256 "$1" | cut -d' ' -f1; }
else
  fail "sha256sum or shasum is needed"
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

curl -fsSL "$site/agenticid.mjs" -o "$tmp/agenticid" || fail "download failed"
curl -fsSL "$site/agenticid.mjs.sha256" -o "$tmp/sum" || fail "checksum download failed"
want="$(cut -d' ' -f1 < "$tmp/sum")"
got="$(hash "$tmp/agenticid")"
[ "$want" = "$got" ] || fail "checksum mismatch, nothing was installed"

mkdir -p "$dir"
chmod 755 "$tmp/agenticid"
mv "$tmp/agenticid" "$dir/agenticid"
echo "Installed $dir/agenticid"
case ":$PATH:" in
  *":$dir:"*) ;;
  *) echo "Add it to your PATH:  export PATH=\"$dir:\$PATH\"" ;;
esac
echo "Next: agenticid login --workspace <name> --agent <agent ID>   (keys are saved in ~/.agenticid/config.yaml)"
