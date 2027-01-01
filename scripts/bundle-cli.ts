import { join } from "node:path";

import { build } from "esbuild";

// Module comments in the bundle name paths from the repo root, so it always builds from there.
const root = join(import.meta.dirname, "..");

/** The CLI as one file that Node 24 runs, built the same way every time. */
export async function bundleCli(): Promise<string> {
  const { outputFiles } = await build({
    absWorkingDir: root,
    entryPoints: ["cli/src/bin.ts"],
    write: false,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node24",
    banner: { js: "#!/usr/bin/env node" },
    legalComments: "none",
    logLevel: "warning",
    outfile: join(root, "backend/public/agenticid.mjs"),
    // yaml's Node build is CommonJS and needs require(), which an ES module bundle lacks; its plain ES module build
    // (published as the "default" export, no browser APIs) bundles cleanly.
    alias: { yaml: "./cli/node_modules/yaml/browser/index.js" },
  });
  const [file] = outputFiles;
  if (file === undefined) throw new Error("The CLI bundle is empty");
  return file.text;
}
