import { ApiProblemError } from "../api/problem";
import { askedRef } from "./asked-ref";
import { withRepo } from "./backend";
import { commitsFrom } from "./commits-from";
import type { Who } from "./model";
import { openRepo } from "./open-repo";
import { pathParts } from "./path-parts";

export type FileQuery = { ref?: string | undefined; path: string };
export type OpenedFile = { path: string; ref: string; commit: string; blob: Blob };

/** One file of a repository at a branch or commit. */
export async function openFile(who: Who, repoId: string, query: FileQuery): Promise<OpenedFile> {
  const { repo } = await openRepo(who, repoId);
  const path = pathParts(query.path).join("/");
  if (!path) throw new ApiProblemError(422, "invalid_path", "Say which file (?path=)");
  const ref = askedRef(repo, query.ref);
  return withRepo(repo.id, async (handle) => {
    const [commit] = await commitsFrom(handle, repo, { ref, limit: 1 });
    const blob = commit && (await handle.readFile({ ref: commit.hash, path }));
    if (!blob) throw new ApiProblemError(404, "not_found", "No such file");
    return { path, ref, commit: commit.hash, blob };
  });
}
