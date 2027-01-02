import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { checkWorkflow } from "./check-workflow.ts";
import type { Problem } from "./check-workflow.ts";

/** How many workflow files a repo has, and every problem in them. */
export type FolderReport = {
  files: number;
  problems: readonly (Problem & { file: string })[];
};

/** Checks every workflow file under `<root>/.github/workflows`. */
export function checkFolder(root: string): FolderReport {
  const folder = join(root, ".github", "workflows");
  const files = (existsSync(folder) ? readdirSync(folder) : [])
    .filter((name) => /\.ya?ml$/u.test(name))
    .toSorted()
    .map((name) => join(folder, name));
  const problems = files.flatMap((file) =>
    checkWorkflow(readFileSync(file, "utf8")).map((problem) => ({ ...problem, file })),
  );
  return { files: files.length, problems };
}
