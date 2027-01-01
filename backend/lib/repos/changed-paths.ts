import type { RepoHandle, TreeEntry } from "./storage-types";

export type Change = { path: string; change: "added" | "modified" | "deleted" };

/** A commit lists at most this many changed paths. */
const CHANGE_CAP = 300;

type Folder = { after: string | null; before: string | null; prefix: string };

const folderHash = (entry: TreeEntry | undefined): string | null =>
  entry?.type === "tree" ? entry.hash : null;

const isFile = (entry: TreeEntry | undefined): boolean =>
  entry !== undefined && entry.type !== "tree";

const isSame = (now: TreeEntry | undefined, then: TreeEntry | undefined): boolean =>
  now?.hash === then?.hash && now?.mode === then?.mode;

function fileChange(
  now: TreeEntry | undefined,
  then: TreeEntry | undefined,
): Change["change"] | null {
  if (isFile(now)) return isFile(then) ? "modified" : "added";
  return isFile(then) ? "deleted" : null;
}

async function readEntries(
  handle: RepoHandle,
  hash: string | null,
): Promise<Map<string, TreeEntry>> {
  const entries = hash === null ? null : await handle.readTree(hash);
  return new Map(entries?.map((entry) => [entry.name, entry]));
}

/** Adds what changed in one folder to `changes`, and stops once there is one more than the cap. */
async function collect(handle: RepoHandle, folder: Folder, changes: Change[]): Promise<void> {
  const [now, then] = await Promise.all([
    readEntries(handle, folder.after),
    readEntries(handle, folder.before),
  ]);
  const names = new Set([...now.keys(), ...then.keys()]);
  for (const name of [...names].toSorted()) {
    if (changes.length > CHANGE_CAP) return;
    const [entry, old] = [now.get(name), then.get(name)];
    if (isSame(entry, old)) continue;
    const path = `${folder.prefix}${name}`;
    const change = fileChange(entry, old);
    if (change) changes.push({ path, change });
    const [after, before] = [folderHash(entry), folderHash(old)];
    if (after !== null || before !== null) {
      await collect(handle, { after, before, prefix: `${path}/` }, changes);
    }
  }
}

/** The paths that differ between two trees, in order of name. A folder with the same hash in both is not read. */
export async function changedPaths(
  handle: RepoHandle,
  after: string,
  before: string | null,
): Promise<{ changes: Change[]; changesTruncated: boolean }> {
  const changes: Change[] = [];
  await collect(handle, { after, before, prefix: "" }, changes);
  return { changes: changes.slice(0, CHANGE_CAP), changesTruncated: changes.length > CHANGE_CAP };
}
