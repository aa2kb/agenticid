import { askedRef } from "./asked-ref";
import { withRepo } from "./backend";
import { commitsFrom } from "./commits-from";
import type { Who } from "./model";
import { openRepo } from "./open-repo";
import { shownCommit } from "./shown-commit";
import type { ApiCommit } from "./shown-commit";

const PAGE = 30;
const MOST = 100;

type CommitsQuery = {
  ref?: string | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
};

/** A page of commits, newest first. `next` is the offset of the page after it, or null on the last one. */
export async function listCommits(
  who: Who,
  repoId: string,
  query: CommitsQuery,
): Promise<{ ref: string; commits: ApiCommit[]; next: number | null }> {
  const { repo } = await openRepo(who, repoId);
  const ref = askedRef(repo, query.ref);
  const limit = Math.min(Math.max(query.limit ?? PAGE, 1), MOST);
  const offset = Math.max(query.offset ?? 0, 0);
  return withRepo(repo.id, async (handle) => {
    const found = await commitsFrom(handle, repo, { ref, limit: limit + 1, offset });
    return {
      ref,
      commits: found.slice(0, limit).map((commit) => shownCommit(commit)),
      next: found.length > limit ? offset + limit : null,
    };
  });
}
