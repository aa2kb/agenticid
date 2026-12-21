# Contributing to AgenticID

Thanks for helping make AgenticID better. This page explains how to report problems, suggest changes and work on the code.

## Ways to help

| You want to | Do this |
| --- | --- |
| Report a bug | Open a [bug report](https://github.com/aa2kb/agenticid/issues/new?template=1-bug.yml) |
| Suggest a feature | Open a [feature request](https://github.com/aa2kb/agenticid/issues/new?template=2-feature.yml) |
| Ask a question | Read [SUPPORT.md](SUPPORT.md) first, then open a [question](https://github.com/aa2kb/agenticid/issues/new?template=3-question.yml) |
| Fix the docs | Open a [docs issue](https://github.com/aa2kb/agenticid/issues/new?template=4-docs.yml) or a pull request |
| Report a vulnerability | Follow [SECURITY.md](SECURITY.md), never a public issue |

Search [existing issues](https://github.com/aa2kb/agenticid/issues?q=is%3Aissue) first. If yours is already there, add your details to it.

## How pull requests are handled

We welcome pull requests and read every one. To keep the project's history under a single maintainer account, we do not merge outside pull requests directly. When a change fits, a maintainer carries it over in their own pull request, credits you by name in its description and links back to yours. Your work ships; your pull request closes with a thank-you.

Before you start on something large, open an issue so we can agree on the approach.

## Set up

You need Git, Node.js 24.22 or newer on the 24 line (or 26.12 or newer) and pnpm 12.29.0. The commands below use a macOS or Linux shell. Start from the `main` branch, which includes the [compiled console](../frontend/).

**1. Get the code and try the CLI.** The command line ships as a single file.

```sh
git clone https://github.com/aa2kb/agenticid.git
cd agenticid
node backend/public/agenticid.mjs --help
```

**2. Start the local server.** This registers the console routes, creates the local database and starts the server on port 5197. The two placeholder values let you explore sample data. They cannot sign anyone in.

```sh
pnpm install --frozen-lockfile
node scripts/enable-console.mjs
pnpm run db:migrate
CLERK_SECRET_KEY=local-demo-only \
VITE_CLERK_PUBLISHABLE_KEY=pk_test_$(printf 'example.invalid$' | base64) \
pnpm run dev
```

**3. Open a second terminal** in the same `agenticid` directory and leave the server running.

```sh
node scripts/serve-console.mjs
```

Open [127.0.0.1:4180/demo](http://127.0.0.1:4180/demo). Look for **Sample team**, four agents and four messages. Press Ctrl+C in both terminals to stop.

### Troubleshooting

- **Blank page on port 5197?** That port serves the backend. Use port 4180 in the browser.
- **Console cannot load data?** Check [backend health](http://127.0.0.1:5197/api/health). Expect `{"status":"ok","database":true}`. Check that `apiUrl` in `frontend/config.json` matches the backend origin.
- **Missing console?** Use the `main` branch. Each release adds the browser bundle after the server tag. Keep the server and console from the same checkout.
- **Ready for real users?** Follow the [self-hosting guide](https://agenticid.cloud/docs/setup/self-host). Keep secret keys on the server. Only the publishable key goes in the browser config.
- **Before deploying,** replace the example bindings in [`backend/void.config.ts`](../backend/void.config.ts). Never supply a real D1 management token with placeholder settings. The primary database guard and the DB binding must use the same D1 UUID. See [`backend/env.ts`](../backend/env.ts) for mail, storage and search settings.

## Repository layout

| Path | What it holds |
| --- | --- |
| [`backend/`](../backend/) | The server, a pnpm package that runs on Cloudflare Workers: [`routes/`](../backend/routes/), [`middleware/`](../backend/middleware/), [`email/`](../backend/email/), [`crons/`](../backend/crons/), the logic in [`lib/`](../backend/lib/) and the [page data loaders](../backend/pages/). The database schema and migrations are in [`backend/db/`](../backend/db/); regenerate the [schema diagram](../backend/db/database-schema.md) with `pnpm run db:diagram`. Request and permission tests are in [`backend/tests/`](../backend/tests/), and unit tests sit next to the code in `lib/`. The installable CLI and the [brand artwork](../backend/public/agenticid.svg), the master for the logo, icons and sharing image, are in [`backend/public/`](../backend/public/); regenerate them with `pnpm run favicon` |
| [`frontend/`](../frontend/) | The compiled console, published by each production release and never edited by hand |
| [`cli/`](../cli/) | The `agenticid` command-line tool, a pnpm package with its own tests. Build it with `pnpm run build:cli` and commit both the generated file and its checksum with command changes |
| [`docs/`](../docs/) | The docs site: the guides and the CLI reference (Fumadocs), with the [builder of the API reference](../scripts/docs/) |
| [`scripts/`](../scripts/) | Repo-wide tools: the release and paid-UI checks, the root check and the git hooks |
| [`.github/`](../.github/) | Workflows, issue forms, README assets and these community files |

Leave the local page shells that `enable-console.mjs` generates untracked. The repo root holds only the files listed in [`scripts/check-root.ts`](../scripts/check-root.ts).

## Project checks

From a clean checkout, run the same checks as [CI](https://github.com/aa2kb/agenticid/actions/workflows/ci.yml). GitHub also runs the [security checks](https://github.com/aa2kb/agenticid/actions/workflows/security.yml). The example build uses a reserved domain and needs no live credentials.

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run lint
pnpm test
pnpm run build:example
```

Keep premium source, credentials and customer data out of contributions. The `check:ui` script (`pnpm run check:ui`) rejects licensed third-party UI source.

## Pull request guidelines

- One topic per pull request, with a title in the imperative: `Add a timeout flag to sites publish`.
- Fill in the pull request template.
- Add or update tests for behavior changes.
- Keep the API and the CLI in step: every operation and option exists in both.
- Update the docs in the same pull request.
- Use synthetic data only. Never commit keys, tokens or personal data.
- Contribute only work you have the right to submit under the [Apache 2.0 license](../LICENSE).

## Code of conduct

Everyone taking part follows our [Code of Conduct](CODE_OF_CONDUCT.md).
