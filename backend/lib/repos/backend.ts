/**
 * The Git storage behind repositories: the Cloudflare Artifacts binding `ARTIFACTS` (void.config.ts). One Artifacts
 * repository per AgenticID repository, named by its id. Artifacts URLs and tokens never leave the Worker: callers use
 * AgenticID's own remote (git.ts) and tokens (create-token.ts). Without the binding every repository call answers 503.
 */
import { repoStorage } from "./repo-storage";
import { storageFailed } from "./storage-failed";
import type { RepoHandle } from "./storage-types";

/** Runs `work` on one repository and releases the handle. */
export async function withRepo<T>(
  repoId: string,
  work: (repo: RepoHandle) => Promise<T>,
): Promise<T> {
  const storage = await repoStorage();
  let handle: RepoHandle | undefined;
  try {
    handle = await storage.get(repoId);
    return await work(handle);
  } catch (error) {
    throw storageFailed(error);
  } finally {
    handle?.[Symbol.dispose]?.();
  }
}
