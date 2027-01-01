/** Writes the CLI that the backend serves: backend/public/agenticid.mjs, plus its SHA-256 for the installer. */
import { chmod, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { bundleCli } from "./bundle-cli.ts";
import { hashFile } from "./console-files/hash-file.ts";

const output = join(import.meta.dirname, "..", "backend/public/agenticid.mjs");
const shownCharacters = 12;

const code = await bundleCli();
const hash = hashFile(code);
await writeFile(output, code);
await chmod(output, "755");
await writeFile(`${output}.sha256`, `${hash}  agenticid.mjs\n`);
console.log(`backend/public/agenticid.mjs ${hash.slice(0, shownCharacters)}`);
