import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Writes the command-line reference of the docs site (docs/content/docs/cli/) from the real CLI registry, the
 * `commands` array of cli/src/commands.ts, so a command added there appears in the docs at the next build. The generated
 * folder is not committed. It also lists, for each command, the API operations whose CLI sample points to it
 * (backend/lib/api/cli-samples.ts). Run by `pnpm run build:docs` (docs `pnpm run build`). Docs:.
 */
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(root, "docs", "content", "docs", "cli");

/** Loads TypeScript sources of the CLI and the samples through esbuild, so their extensionless imports work. */
async function load(entry) {
  const result = await build({
    entryPoints: [join(root, entry)],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    target: "node24",
    logLevel: "warning",
    // yaml's Node build is CommonJS and calls require(), which an ESM data: import lacks; its ESM build works the same.
    alias: { yaml: join(root, "cli/node_modules/yaml/browser/index.js") },
  });
  const code = result.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
}

const { commands } = await load("cli/src/commands.ts");
const { GLOBAL_FLAGS } = await load("cli/src/args.ts");
const { VERSION } = await load("cli/src/main.ts");
const { CLI_SAMPLES } = await load("backend/lib/api/cli-samples.ts");

/** MDX would read `<slug>` or `{x}` as code: escape them outside of inline code. */
const esc = (text) =>
  text
    .split(/(`[^`]*`)/g)
    .map((part, i) =>
      i % 2
        ? part
        : part
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll("{", "&#123;")
            .replaceAll("}", "&#125;"),
    )
    .join("");
const cell = (text) => esc(text).replaceAll("|", String.raw`\|`);
const yamlString = (text) => JSON.stringify(text);

const flagUsage = (f) =>
  `--${f.name}${f.type === "boolean" ? "" : f.type === "list" ? " <a,b>" : f.type === "repeat" ? " <text>…" : f.type === "number" ? " <n>" : " <text>"}`;
const commandName = (cmd) => `agenticid ${cmd.path.join(" ")}`;

/** The operations (`METHOD /v1/path`) that name this command in their CLI sample. */
function operationsFor(cmd) {
  const prefix = commandName(cmd);
  return Object.entries(CLI_SAMPLES)
    .filter(([, lines]) => lines.some((line) => line === prefix || line.startsWith(`${prefix} `)))
    .map(([operation]) => operation);
}

function commandSection(cmd) {
  const args = cmd.positionals.map((p) => (p.required ? `<${p.name}>` : `[${p.name}]`)).join(" ");
  const parts = [
    `## \`${commandName(cmd)}\``,
    "",
    `${esc(cmd.summary)}.`,
    "",
    "```bash",
    `${commandName(cmd)}${args ? ` ${args}` : ""} [flags]`,
    "```",
    "",
  ];
  parts.push(
    cmd.auth
      ? "Needs a signed-in key (`agenticid login` or `AGENTICID_API_KEY`)."
      : "Needs no key.",
    "",
  );
  if (cmd.positionals.length > 0) {
    parts.push("**Arguments**", "", "| Argument | Required | Description |", "| --- | --- | --- |");
    for (const p of cmd.positionals) {
      parts.push(`| \`${p.name}\` | ${p.required ? "yes" : "no"} | ${cell(p.description)} |`);
    }
    parts.push("");
  }
  if (cmd.flags.length > 0) {
    parts.push("**Flags**", "", "| Flag | Type | Description |", "| --- | --- | --- |");
    for (const f of cmd.flags) {
      parts.push(`| \`${flagUsage(f)}\` | ${f.type} | ${cell(f.description)} |`);
    }
    parts.push("", "Every command also takes the [global flags](/cli#global-flags).", "");
  } else {
    parts.push(
      "No flags of its own; every command takes the [global flags](/cli#global-flags).",
      "",
    );
  }
  parts.push("**Example**", "", "```bash", cmd.example, "```", "");
  const operations = operationsFor(cmd);
  if (operations.length > 0) {
    parts.push(
      `**API equivalent**: ${operations.map((o) => `\`${o}\``).join(", ")}, described in the [API reference](/docs/api-reference).`,
      "",
    );
  }
  return parts.join("\n");
}

/** `mail list` belongs to the group `mail`; a command that stands alone (`login`, `whoami`, `commands`) goes to "general". */
const counts = new Map();
for (const cmd of commands) counts.set(cmd.path[0], (counts.get(cmd.path[0]) ?? 0) + 1);
const groupOf = (cmd) =>
  cmd.path.length > 1 || counts.get(cmd.path[0]) > 1 ? cmd.path[0] : "general";

const groups = new Map();
for (const cmd of commands) {
  const group = groupOf(cmd);
  groups.set(group, [...(groups.get(group) ?? []), cmd]);
}
// "general" first, then groups in registry order.
const order = ["general", ...[...groups.keys()].filter((g) => g !== "general")].filter((g) =>
  groups.has(g),
);
const titles = { general: "Account and general commands", repos: "Repository commands" };
const titleOf = (group) => titles[group] ?? `${group[0].toUpperCase()}${group.slice(1)} commands`;

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

const overview = `---
title: CLI reference
description: Every agenticid command, its arguments, flags and an example, generated from the command line itself.
---

{/* Generated by scripts/docs/generate.mjs from cli/src/commands.ts. Do not edit: change the CLI and rebuild. */}

This reference is generated from the command registry of \`agenticid\` ${VERSION}, so it always lists exactly the commands that exist.
New to the CLI? Start with [Install the CLI](/setup/install-cli) and [Sign in and keys](/setup/authentication).

## Commands

| Command | What it does |
| --- | --- |
${commands
  .map(
    (cmd) =>
      `| [\`${commandName(cmd)}\`](/cli/${groupOf(cmd)}#${commandName(cmd)
        .replaceAll(/[^a-z0-9]+/gi, "-")
        .toLowerCase()
        .replaceAll(/^-|-$/g, "")}) | ${cell(cmd.summary)} |`,
  )
  .join("\n")}

\`agenticid help <command>\` (or \`<command> --help\`) prints the same synopsis, flags and example in the terminal.
\`agenticid commands\` prints the whole tree as JSON, for tools.

## Global flags

Every command takes these.

| Flag | Type | Description |
| --- | --- | --- |
${GLOBAL_FLAGS.map((f) => `| \`${f.short ? `-${f.short}, ` : ""}${flagUsage(f)}\` | ${f.type} | ${cell(f.description)} |`).join("\n")}

## Environment variables

| Variable | Effect |
| --- | --- |
| \`AGENTICID_API_KEY\` | The key to use. Always wins over a saved key; use it in CI and in agents. |
| \`AGENTICID_WORKSPACE\` | The workspace in \`~/.agenticid/config.yaml\` to use (same as \`--workspace\`; \`AGENTICID_PROFILE\` is its older name). |
| \`AGENTICID_AGENT\` | The agent ID to act as, with its saved key (same as the global \`--agent\`). |
| \`AGENTICID_HOME\` | Keep the CLI's config folder here instead of \`~/.agenticid\`. |
| \`AGENTICID_API_URL\` | API address (same as \`--api-url\`). Must be \`https://\`, except for localhost. |

## Output

Output is JSON when it is piped or with \`--json\`, and tables or plain lines on a terminal. Errors are JSON on standard
error: \`{"error":{"code":"...","message":"..."}}\`.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | ok |
| 1 | usage: a wrong or missing argument or flag |
| 2 | sign-in needed (no key, or the key was refused with 401) |
| 3 | the API refused the request (403, 404, 409, ...) |
| 4 | network: no answer within 30 seconds, or the API cannot be reached |

## The API behind the commands

Every command calls the public HTTP API. The [API reference](/docs/api-reference) shows, on each
operation, the \`agenticid\` command that does the same thing.
`;
await writeFile(join(OUT, "index.mdx"), overview);

for (const group of order) {
  const members = groups.get(group);
  const body = `---
title: ${yamlString(titleOf(group))}
description: ${yamlString(members.map((c) => c.path.join(" ")).join(", "))}
---

{/* Generated by scripts/docs/generate.mjs from cli/src/commands.ts. Do not edit. */}

${members.map(commandSection).join("\n")}`;
  await writeFile(join(OUT, `${group}.mdx`), body);
}

await writeFile(
  join(OUT, "meta.json"),
  `${JSON.stringify({ title: "CLI reference", pages: ["index", ...order] }, null, 2)}\n`,
);
console.log(
  `cli reference: ${commands.length} commands in ${order.length} pages (${order.join(", ")})`,
);
