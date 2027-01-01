import type { ReadFolder } from "./folder-reader";
import type { CommitMeta, TreeEntry } from "./storage-types";

/** How far back to look for each entry's last commit. */
const HISTORY_SCAN = 50;

const version = (entry: TreeEntry): string => `${entry.mode} ${entry.hash}`;

/**
 * The newest commit in which each entry of a folder differs from the commit before it, by entry name. `commits` are newest first;
 * an entry that last changed further back has no commit here.
 */
export async function lastChanges(
  commits: readonly CommitMeta[],
  entries: readonly TreeEntry[],
  readFolder: ReadFolder,
): Promise<Map<string, CommitMeta>> {
  const last = new Map<string, CommitMeta>();
  let pending = [...entries];
  for (const [index, commit] of commits.slice(0, HISTORY_SCAN).entries()) {
    if (pending.length === 0) break;
    const older = commits[index + 1];
    // The list may end before the first commit; then nobody knows when the rest changed.
    if (!older && commit.parents.length > 0) break;
    const before = older ? await readFolder(older) : null;
    const versions = new Map(before?.map((entry) => [entry.name, version(entry)]));
    const unchanged: TreeEntry[] = [];
    for (const entry of pending) {
      if (versions.get(entry.name) === version(entry)) unchanged.push(entry);
      else last.set(entry.name, commit);
    }
    pending = unchanged;
  }
  return last;
}
