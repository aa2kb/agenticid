import type { CommitMeta, RepoHandle, TreeEntry } from "./storage-types";

export type ReadFolder = (commit: CommitMeta) => Promise<TreeEntry[] | null>;

/** Reads one folder as it was at a commit, or null when the commit had none there. Each tree is fetched only once. */
export function folderReader(handle: RepoHandle, parts: readonly string[]): ReadFolder {
  const trees = new Map<string, Promise<TreeEntry[] | null>>();
  const entriesOf = async (hash: string): Promise<TreeEntry[]> => {
    const reading = trees.get(hash) ?? handle.readTree(hash);
    trees.set(hash, reading);
    return (await reading) ?? [];
  };
  return async (commit) => {
    let entries = await entriesOf(commit.treeHash);
    for (const part of parts) {
      const next = entries.find((entry) => entry.name === part && entry.type === "tree");
      if (!next) return null;
      entries = await entriesOf(next.hash);
    }
    return entries;
  };
}
