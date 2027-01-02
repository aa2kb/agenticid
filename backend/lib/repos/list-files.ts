import { notFound } from "../api/not-found";
import { ApiProblemError } from "../api/problem";
import { askedRef } from "./asked-ref";
import { withRepo } from "./backend";
import { commitsFrom } from "./commits-from";
import { fileEntry } from "./file-entry";
import type { FileEntry } from "./file-entry";
import { folderReader } from "./folder-reader";
import { lastChanges } from "./last-changes";
import type { Who } from "./model";
import { openRepo } from "./open-repo";
import { pathParts } from "./path-parts";
import { shownCommit } from "./shown-commit";
import type { ApiCommit } from "./shown-commit";
import type { CommitMeta, RepoHandle } from "./storage-types";

/** How many commits the file list counts. */
const COUNT_CAP = 1000;

export type FileList = {
  ref: string;
  path: string;
  commit: ApiCommit | null;
  commitCount: number;
  entries: FileEntry[];
};

const foldersFirst = (one: FileEntry, other: FileEntry): number =>
  Number(other.type === "folder") - Number(one.type === "folder") ||
  one.name.localeCompare(other.name);

/** The entries of a folder at the newest of these commits. */
async function entriesAt(
  handle: RepoHandle,
  parts: readonly string[],
  commits: readonly [CommitMeta, ...CommitMeta[]],
): Promise<FileEntry[]> {
  const readFolder = folderReader(handle, parts);
  const found = await readFolder(commits[0]);
  if (!found) throw new ApiProblemError(404, "not_found", "No such folder");
  const last = await lastChanges(commits, found, readFolder);
  return found
    .map((entry) => fileEntry(parts.join("/"), entry, last.get(entry.name)))
    .toSorted(foldersFirst);
}

/** The files of one folder at a branch or commit: folders first, each with the commit that last changed it. */
export async function listFiles(
  who: Who,
  repoId: string,
  query: { ref?: string | undefined; path?: string | undefined },
): Promise<FileList> {
  const { repo } = await openRepo(who, repoId);
  const parts = pathParts(query.path ?? "");
  const path = parts.join("/");
  const ref = askedRef(repo, query.ref);
  return withRepo(repo.id, async (handle) => {
    const [newest, ...older] = await commitsFrom(handle, repo, { ref, limit: COUNT_CAP });
    if (!newest) {
      if (parts.length > 0) throw notFound();
      return { ref, path, commit: null, commitCount: 0, entries: [] };
    }
    const entries = await entriesAt(handle, parts, [newest, ...older]);
    return { ref, path, commit: shownCommit(newest), commitCount: older.length + 1, entries };
  });
}
