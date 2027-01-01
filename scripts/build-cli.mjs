import { createHash } from "node:crypto";
import { chmod, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Bundles the CLI into one file that Node 24 runs: backend/public/agenticid.mjs, plus its SHA-256 for the installer. */
import { build } from "esbuild";

// The repo root, whatever folder the script runs from: module comments in the bundle name paths from here.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// Paths are relative to the repo root: the bundle is served from the backend's public/ folder.
export const OUT = join(ROOT, "backend/public/agenticid.mjs");

/** The bundle as text, built the same way every time. */
export async function bundle() {
  const result = await build({
    absWorkingDir: ROOT,
    entryPoints: ["cli/src/bin.ts"],
    write: false,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node24",
    banner: { js: "#!/usr/bin/env node" },
    legalComments: "none",
    logLevel: "warning",
    outfile: OUT,
    // yaml's Node build is CommonJS and needs require(), which an ES module bundle lacks; its plain ES module build
    // (published as the "default" export, no browser APIs) bundles cleanly.
    alias: { yaml: "./cli/node_modules/yaml/browser/index.js" },
  });
  return result.outputFiles[0].text;
}

export const sha256 = (text) => createHash("sha256").update(text).digest("hex");

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const code = await bundle();
  await writeFile(OUT, code);
  await chmod(OUT, 0o755);
  await writeFile(`${OUT}.sha256`, `${sha256(code)}  agenticid.mjs\n`);
  console.log(`backend/public/agenticid.mjs ${sha256(code).slice(0, 12)}`);
}
