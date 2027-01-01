/**
 * Writes the command-line reference of the docs site (docs/content/docs/cli/) from the real CLI registry, the
 * `commands` array of cli/src/commands.ts, so a command added there appears in the docs at the next build. The generated
 * folder is not committed. It also lists, for each command, the API operations whose CLI sample points to it
 * (backend/lib/api/cli-samples.ts). Run by `pnpm run build:docs` (docs `pnpm run build`).
 */
import { execFileSync } from "node:child_process";
import { join } from "node:path";

import { build } from "esbuild";

import { folders } from "./folders.ts";

const { outputFiles } = await build({
  absWorkingDir: folders.root,
  entryPoints: ["scripts/docs/cli-reference/write-reference.ts"],
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
  target: "node24",
  logLevel: "warning",
  // yaml's Node build is CommonJS and calls require(), which a bundle read from standard input lacks.
  alias: { yaml: join(folders.root, "cli/node_modules/yaml/browser/index.js") },
});
for (const { text } of outputFiles) {
  execFileSync(process.execPath, ["--input-type=module"], {
    cwd: folders.root,
    input: text,
    stdio: ["pipe", "inherit", "inherit"],
  });
}
