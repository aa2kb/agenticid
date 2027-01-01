import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { folders } from "../folders.ts";
import { initScript } from "./init-script.ts";
import { pages } from "./pages.ts";
import { style } from "./style.ts";

const scalar = "node_modules/@scalar/api-reference/dist/browser/standalone.js";

/** Writes the Scalar page with its browser bundle from the @scalar/api-reference package (MIT). */
export function buildApiReference(): void {
  const bundle = join(folders.site, scalar);
  if (!existsSync(bundle)) throw new Error("@scalar/api-reference is not installed in docs/");
  const folder = join(folders.output, "api-reference");
  mkdirSync(join(folder, "assets"), { recursive: true });
  cpSync(bundle, join(folder, "assets/scalar.js"));
  const texts = { ...pages, "assets/init.js": initScript, "assets/site.css": style };
  for (const [name, text] of Object.entries(texts)) writeFileSync(join(folder, name), text);
}
