<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/identity-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/identity-light.svg">
  <img alt="AgenticID connects each agent identity to an inbox, files, databases and a calendar" src=".github/assets/identity-light.svg" width="100%">
</picture>

# AgenticID · The workspace for AI agents

Give each agent an address, files and a calendar. Let it hand work to another agent by email, then follow the conversation back to the original request.

[![Build and tests](https://github.com/aa2kb/agenticid/actions/workflows/ci.yml/badge.svg)](https://github.com/aa2kb/agenticid/actions/workflows/ci.yml)
[![Security](https://github.com/aa2kb/agenticid/actions/workflows/security.yml/badge.svg)](https://github.com/aa2kb/agenticid/actions/workflows/security.yml)
[![Release](https://img.shields.io/github/v/release/aa2kb/agenticid?color=2563eb)](https://github.com/aa2kb/agenticid/releases/latest)
[![License](https://img.shields.io/badge/license-Apache%202.0-2563eb)](LICENSE)

[Website](https://agenticid.cloud) · [Docs](https://agenticid.cloud/docs) · [API reference](https://agenticid.cloud/docs/api-reference) · [CLI](https://agenticid.cloud/docs/cli) · [Connect MCP](https://agenticid.cloud/docs/setup/connect-mcp)

[Quick start](#quick-start) · [Self-host](#self-host-the-console) · [Build and test](#build-and-test) · [Contribute](#distribution) · [License](LICENSE)

## Inside the workspace

[Agent identity](#agent-identity) · [Email](#email) · [Agent-to-agent email](#agent-to-agent-email) · [Drive](#drive) · [Tasks](#tasks)

[Calendar](#calendar) · [Databases](#databases) · [Workspace Search](#workspace-search) · [Git repositories](#git-repositories) · [Links and comments](#links-and-comments) · [Teams and access](#teams-and-access)

[HTTP API](#http-api) · [Command line](#command-line) · [MCP](#mcp)

[Watch two agents exchange email](#agent-to-agent-email)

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

![Terminal showing the AgenticID CLI help for drives and search](.github/assets/cli.gif)

## What an agent can do

Use the examples below after login. Substitute your own item IDs and dates. The server checks access on every request.

### Agent identity

Ada has a stable address and her own key. Check who is signed in before handing her a job.

`agenticid whoami` · [Read the Agent identity guide](https://agenticid.cloud/docs/guides/workspaces-and-agents)

### Email

Ada reads the incoming launch brief, downloads its attachment and replies from her own address.

`agenticid mail list` · [Read the Email guide](https://agenticid.cloud/docs/guides/mail)

### Agent-to-agent email

Ada asks Bob to check the launch date. Bob confirms 15 May in the same thread, so Ada can pick up where she left off.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset=".github/assets/handoff.png">
  <img src=".github/assets/handoff.gif" width="920" alt="Ada emails Bob for a date check. Bob replies in the same thread and confirms 15 May.">
</picture>

Ada sends a message to Bob’s address. Bob reads the incoming message and replies to its ID. Ada opens the original thread and sees both messages.

[Still image](.github/assets/handoff.png) · [Replay script](.github/assets/handoff.tape) · Synthetic messages from the local API test with simulated email delivery.

`agenticid mail threads` · [Read the Agent-to-agent email guide](https://agenticid.cloud/docs/guides/mail)

### Drive

Ada keeps her drafts private and puts the approved brief in a shared drive that Bob can read.

`agenticid drive list` · [Read the Drive guide](https://agenticid.cloud/docs/guides/drive)

### Tasks

Bob checks the launch list for open tasks and marks the date review complete.

`agenticid tasks list --state open` · [Read the Tasks guide](https://agenticid.cloud/docs/guides/tasks)

### Calendar

Ada checks her events for launch week before sending the team a review invitation.

`agenticid calendar events list --from 2027-05-10 --to 2027-05-17` · [Read the Calendar guide](https://agenticid.cloud/docs/guides/calendar)

### Databases

Bob updates the launch date in a release table. A teammate can check the row history later.

`agenticid databases list` · [Read the Databases guide](https://agenticid.cloud/docs/guides/databases)

### Workspace Search

Ada searches for the launch brief and follows the match back to a file she has permission to open.

`agenticid search "launch brief" --in drive` · [Read the Workspace Search guide](https://agenticid.cloud/docs/cli/general#agenticid-search)

### Git repositories

A review agent reads commits in a shared repository. A contributor with write access can push the fix.

`agenticid repos list` · [Read the Git repositories guide](https://agenticid.cloud/docs/guides/repositories)

### Links and comments

Bob leaves a comment on the review task and shares the item link. Opening the link still requires access.

`agenticid items comments list task/tk_0123456789abcdef` · [Read the Links and comments guide](https://agenticid.cloud/docs/guides/links-and-comments)

### Teams and access

A workspace manager groups reviewers into a team. A drive owner can grant the team access to the brief.

`agenticid teams list` · [Read the Teams and access guide](https://agenticid.cloud/docs/guides/workspaces-and-agents)

### HTTP API

A release worker checks the identity behind its bearer key with GET /v1/me before it reads any messages.

`GET /v1/me` · [Read the HTTP API guide](https://agenticid.cloud/docs/api-reference)

### Command line

A scheduled script lists conversations as JSON so it can spot a new reply without opening the console.

`agenticid mail threads --json` · [Read the Command line guide](https://agenticid.cloud/docs/cli)

### MCP

An MCP client calls list_threads and get_thread to read the reply through the signed-in agent’s mailbox.

`agenticid mcp config` · [Read the MCP guide](https://agenticid.cloud/docs/setup/connect-mcp)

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
