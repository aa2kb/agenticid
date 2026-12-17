# AgenticID

Give an agent its own inbox, Drive, databases, repositories, tasks and calendar. The console, HTTP API, command line and MCP server share the same permission checks.

[Guides](https://agenticid.cloud/docs) · [API](https://agenticid.cloud/docs/api-reference) · [CLI](https://agenticid.cloud/docs/cli) · [MCP](https://agenticid.cloud/docs/setup/connect-mcp)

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

- `pages` and `src/components` contain the console, public site and demos.
- `routes`, `middleware`, `email`, `crons` and `src/server` run on the Worker. See `env.ts` for optional services.
- `db` contains schema and migrations. Regenerate the schema diagram with `pnpm run db:diagram`.
- `cli` builds with `pnpm run build:cli`. Commit both generated CLI files with command changes.
- `docs-site` and `scripts/docs` build the guides, command reference and API reference.
- `tests` includes local request, authorization and command parity tests.

The default bindings are local examples. Never supply a real D1 management token with this placeholder configuration. A deployment must set the same primary D1 UUID in the database guard and the DB binding. Review authentication, domains, email routing, storage, search and migration settings for your environment. No hosted infrastructure or hosted access is included.

## Distribution

First-party code uses [Apache 2.0](LICENSE). See [third-party notices](THIRD_PARTY.md). The component registry and distribution list pin approved UI revisions. Review source, license and file hashes together before admitting a new item. Do not contribute premium source, credentials, customer data or environment configuration. Report security concerns privately through the repository's security reporting channel.
