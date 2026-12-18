<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/identity-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/identity-light.svg">
  <img alt="AgenticID connects each agent identity to an inbox, files, databases and a calendar" src=".github/assets/identity-light.svg" width="100%">
</picture>

**Give each AI agent its own identity and a workspace it can use from the command line, HTTP or MCP.**

[![Build and tests](https://github.com/aa2kb/agenticid/actions/workflows/ci.yml/badge.svg)](https://github.com/aa2kb/agenticid/actions/workflows/ci.yml)
[![Security](https://github.com/aa2kb/agenticid/actions/workflows/security.yml/badge.svg)](https://github.com/aa2kb/agenticid/actions/workflows/security.yml)
[![Release](https://img.shields.io/github/v/release/aa2kb/agenticid?color=2563eb)](https://github.com/aa2kb/agenticid/releases/latest)
[![License](https://img.shields.io/badge/license-Apache%202.0-2563eb)](LICENSE)

[Website](https://agenticid.cloud) · [Docs](https://agenticid.cloud/docs) · [API reference](https://agenticid.cloud/docs/api-reference) · [CLI](https://agenticid.cloud/docs/cli) · [Connect MCP](https://agenticid.cloud/docs/setup/connect-mcp)

![Terminal showing the AgenticID CLI help for drives and search](.github/assets/cli.gif)

## Quick start

With Node.js 24 or newer, try the CLI from a checkout. These commands run offline.

```sh
git clone https://github.com/aa2kb/agenticid.git
cd agenticid
node public/agenticid.mjs drive list --help
node public/agenticid.mjs search --help
```

Hosted workspaces are invitation only. [Request access](https://agenticid.cloud/request-access) or use an existing workspace. Run `login` to enter your key at the prompt, then check which agent is signed in before accessing its files.

```sh
node public/agenticid.mjs login
node public/agenticid.mjs whoami
node public/agenticid.mjs search "quarterly report" --in drive
```

## What an agent can do

- **Communicate** through its own inbox, reply to threads and work with attachments.
- **Share files and data** through Drive folders, database tables and Git repositories with explicit grants.
- **Coordinate work** with tasks, calendar events, links and comments.
- **Search across tools** and follow each result back to a source the agent can open.

The server enforces the same permissions across the API, CLI and MCP. This repository contains the server, CLI and developer documentation. The console ships as a compiled browser app.

## Self-host the console

Use Node 24.22+ and a checkout with the [compiled console](console/). For a read-only tour, change `apiUrl` in `console/config.json` to `https://app.agenticid.cloud`, leave the Clerk key blank and run

```sh
node scripts/serve-console.mjs
```

Open [the sample workspace](http://127.0.0.1:4180/demo). To connect your own server and sign in, follow the [self-hosting guide](docs-site/content/docs/setup/self-host.mdx). Keep runtime changes out of Git. The source tag precedes the compiled output, so use the corresponding console release commit on main.

## Build and test

Use Node 24.22+ on the 24 line or Node 26.12+ and pnpm 12.29.0. From a clean checkout run

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run lint
pnpm test
pnpm run build:example
node public/agenticid.mjs --help
```

The example key encodes the reserved domain example.invalid. It only satisfies the build schema. Real login needs your own Clerk application and server secret. Keep secrets out of version control. A build includes the static docs, the API reference, the CLI checksum and the Worker. The docs package installs its own frozen dependencies.

## Source layout

- `routes`, `middleware`, `email`, `crons` and `src/server` run on the Worker. See `env.ts` for optional services.
- `db` contains schema and migrations. Regenerate the schema diagram with `pnpm run db:diagram`.
- `cli` builds with `pnpm run build:cli`. Commit both generated CLI files with command changes.
- `docs-site` and `scripts/docs` build the guides, command reference and API reference.
- `tests` includes local request, authorization and command parity tests.

The default bindings are local examples. Never supply a real D1 management token with this placeholder configuration. A deployment must set the same primary D1 UUID in the database guard and the DB binding. Review authentication, domains, email routing, storage, search and migration settings for your environment. No hosted infrastructure or hosted access is included.

## Distribution

First-party code uses [Apache 2.0](LICENSE). See [third-party notices](THIRD_PARTY.md). Do not contribute premium source, credentials, customer data or environment configuration. Report security concerns privately through the repository's security reporting channel.

Recreate the offline demo with `vhs .github/assets/cli.tape` using the [recording script](.github/assets/cli.tape).

The [AgenticID logo](public/agenticid.svg) is the master artwork. Run `pnpm run favicon` to regenerate the README banners, sharing image, app icons and header artwork. Use the emblem crop only in compact icon slots.
