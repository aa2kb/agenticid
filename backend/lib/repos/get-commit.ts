import { ApiProblemError } from "../api/problem";
import { logFailure } from "../log-failure";
import { withRepo } from "./backend";
import { changedPaths } from "./changed-paths";
import type { Change } from "./changed-paths";
import { isCommitHash } from "./commit-hash";
import type { Who } from "./model";
import { openRepo } from "./open-repo";
import { shownCommit } from "./shown-commit";
import type { ApiCommit } from "./shown-commit";
import type { CommitMeta, RepoHandle } from "./storage-types";

export type CommitDetail = ApiCommit & { changes: Change[]; changesTruncated: boolean };

const noSuchCommit = (): ApiProblemError => new ApiProblemError(404, "not_found", "No such commit");

/** A hash that names a tree or a file is not a commit either, and the storage refuses it. */
async function findCommit(handle: RepoHandle, sha: string): Promise<CommitMeta> {
  let found: CommitMeta | null;
  try {
    found = await handle.readCommit(sha);
  } catch (error) {
    found = logFailure("No commit has the hash")(error);
  }
  if (!found) throw noSuchCommit();
  return found;
}

/** One commit and the paths it changed against its first parent: for a merge, what it brought into the branch. */
export async function getCommit(who: Who, repoId: string, sha: string): Promise<CommitDetail> {
  const { repo } = await openRepo(who, repoId);
  if (!isCommitHash(sha)) throw noSuchCommit();
  return withRepo(repo.id, async (handle) => {
    const found = await findCommit(handle, sha);
    const [parentHash] = found.parents;
    const parent = parentHash === undefined ? null : await handle.readCommit(parentHash);
    const changed = await changedPaths(handle, found.treeHash, parent?.treeHash ?? null);
    return { ...shownCommit(found), ...changed };
  });
}
