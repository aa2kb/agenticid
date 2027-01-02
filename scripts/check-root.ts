/**
 * Fails when the repo root holds anything the standard layout does not list (Solutions Architect template,
 * "Repo layout"). Reads the tracked files, so local caches and build output never count.
 * Run by CI (`node scripts/check-root.ts`). To allow a file a tool really needs at the root, add it to
 * ROOT_ITEM_EXCEPTIONS (scripts/repo-root/allowed-root-items.ts) and write the reason in the private main repo's
 * docs/decisions/.
 */
import { execFileSync } from "node:child_process";

import { findUnexpectedItems } from "./repo-root/find-unexpected-items.ts";
import { listRootItems } from "./repo-root/list-root-items.ts";

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);
const extra = findUnexpectedItems(files);
if (extra.length > 0) {
  console.error(`check-root: not allowed at the repo root: ${extra.join(", ")}`);
  console.error(
    "Move it into backend/, cli/, docs/, scripts/ or .github/, or set the tool's path option (see scripts/check-root.ts).",
  );
  process.exitCode = 1;
} else {
  console.log(`check-root: ${listRootItems(files).length} root items, all allowed`);
}
