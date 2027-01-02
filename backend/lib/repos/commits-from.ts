import { ApiProblemError } from "../api/problem";
import type { RepoRow } from "./model";
import type { CommitMeta, RepoHandle } from "./storage-types";

type Stretch = { ref: string; limit: number; offset?: number };

/** The commits from `ref`, newest first. An empty default branch is an empty list; any other unknown ref is a 404. */
export async function commitsFrom(
  handle: RepoHandle,
  repo: RepoRow,
  { ref, limit, offset = 0 }: Stretch,
): Promise<CommitMeta[]> {
  const found = await handle.log({ ref, limit, offset });
  if (found.length === 0 && offset === 0 && ref !== repo.defaultBranch) {
    throw new ApiProblemError(404, "ref_not_found", "No such branch or commit");
  }
  return found;
}
