import { globSync } from "node:fs";
import { join } from "node:path";

import { folders } from "../folders.ts";

const notPages: ReadonlySet<string> = new Set(["404", "_not-found"]);

/** The paths of the built Fumadocs pages below /docs; the first page is "". */
export function listDocsPaths(): readonly string[] {
  return globSync("**/*.html", { cwd: join(folders.output, "docs") })
    .filter((file) => !file.split("/").includes("_next"))
    .map((file) => file.replace(/\.html$/, "").replace(/(^|\/)index$/, ""))
    .filter((path) => !notPages.has(path))
    .toSorted();
}
