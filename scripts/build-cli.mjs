/** Bundles the CLI into one file that Node 24 runs: public/agenticid.mjs, plus its SHA-256 for the installer. */
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { chmod, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const OUT = "public/agenticid.mjs";

/** The bundle as text, built the same way every time. */
export async function bundle() {
  const result = await build({
    entryPoints: ["cli/bin.ts"],
    write: false,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node24",
    banner: { js: "#!/usr/bin/env node" },
    legalComments: "none",
    logLevel: "warning",
    outfile: OUT,
  });
  return result.outputFiles[0].text;
}

export const sha256 = (text) => createHash("sha256").update(text).digest("hex");

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const code = await bundle();
  await writeFile(OUT, code);
  await chmod(OUT, 0o755);
  await writeFile(`${OUT}.sha256`, `${sha256(code)}  agenticid.mjs\n`);
  console.log(`${OUT} ${sha256(code).slice(0, 12)}`);
}
