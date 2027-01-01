import { execFileSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";
import { join } from "node:path";

import { folders } from "./folders.ts";

function runPnpm(...args: readonly string[]): void {
  execFileSync("pnpm", args, {
    cwd: folders.site,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: "inherit",
  });
}

/** Builds the Fumadocs site, which first writes the CLI reference, and copies it to the output folder. */
export function buildGuides(): void {
  runPnpm("install", "--frozen-lockfile"); // its own lockfile (docs/pnpm-lock.yaml)
  runPnpm("run", "build");
  rmSync(folders.output, { force: true, recursive: true });
  cpSync(join(folders.site, "out"), join(folders.output, "docs"), { recursive: true });
}
