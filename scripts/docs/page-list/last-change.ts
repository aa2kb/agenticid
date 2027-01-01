import { spawnSync } from "node:child_process";

import { folders } from "../folders.ts";

const dayLength = 10;

/** The day any of the paths last changed in Git; today when Git does not know them. */
export function lastChange(...paths: readonly string[]): string {
  const { status, stdout } = spawnSync("git", ["log", "-1", "--format=%cs", "--", ...paths], {
    cwd: folders.root,
    encoding: "utf8",
  });
  const day = status === 0 ? stdout.trim() : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : new Date().toISOString().slice(0, dayLength);
}
