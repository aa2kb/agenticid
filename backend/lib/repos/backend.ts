/**
 * The Git storage behind repositories: the Cloudflare Artifacts binding `ARTIFACTS` (void.config.ts). One Artifacts
 * repository per AgenticID repository, named by its id. Artifacts URLs and tokens never leave the Worker: callers use
 * AgenticID's own remote (git.ts) and tokens (tokens.ts). Without the binding every repository call answers 503.
 */
import { ApiProblem } from "../api/problem";

export type TreeEntry = {
  name: string;
  mode: string;
  hash: string;
  type: "tree" | "blob" | "symlink" | "gitlink" | "exec";
};
export type CommitMeta = {
  hash: string;
  treeHash: string;
  message: string;
  author: { name: string; email: string };
  committer: { name: string; email: string };
  parents: string[];
  authoredAt: number;
  committedAt: number;
};
export type RepoHandle = {
  createToken(scope: "read" | "write", ttl: number): Promise<{ plaintext: string }>;
  info(): Promise<{ remote: string; defaultBranch: string; lastPushAt: string | null }>;
  readTree(hash: string): Promise<TreeEntry[] | null>;
  readCommit(hash: string): Promise<CommitMeta | null>;
  log(opts?: { ref?: string; limit?: number; offset?: number }): Promise<CommitMeta[]>;
  readFile(args: { ref: string; path: string }): Promise<Blob | null>;
};
export type RepoStorage = {
  create(
    name: string,
    opts?: { description?: string; setDefaultBranch?: string },
  ): Promise<unknown>;
  get(name: string): Promise<RepoHandle>;
};

let override: RepoStorage | null | undefined;
/** Tests set the storage (null: none configured); pass undefined to go back to the binding. */
export const useRepoStorage = (storage: RepoStorage | null | undefined) => {
  override = storage;
};

export async function repoStorage(): Promise<RepoStorage> {
  let found = override;
  if (found === undefined) {
    try {
      const module = "cloudflare:workers";
      const { env } = (await import(/* @vite-ignore */ module)) as { env: Record<string, unknown> };
      found = (env.ARTIFACTS as RepoStorage | undefined) ?? null;
    } catch {
      found = null;
    }
  }
  if (!found) {
    throw new ApiProblem(
      503,
      "repos_unavailable",
      "Git repositories are not set up on this deployment",
    );
  }
  return found;
}

/** Storage failures are the provider's, not the caller's: they are logged and answered 503. */
export const storageFailed = (error: unknown): ApiProblem => {
  if (error instanceof ApiProblem) return error;
  console.error("Git storage failed", error);
  return new ApiProblem(
    503,
    "repo_storage_unavailable",
    "Git storage did not answer. Try again in a moment",
  );
};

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
    const release = (Symbol as { dispose?: symbol }).dispose;
    if (handle && release) (handle as unknown as Partial<Record<symbol, () => void>>)[release]?.();
  }
}
