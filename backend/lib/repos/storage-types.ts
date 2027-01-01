/** What AgenticID uses of the Cloudflare Artifacts binding, and what the tests' simulator offers in its place. */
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
  /** Seconds since 1970. */
  authoredAt: number;
  committedAt: number;
};
export type RepoHandle = {
  createToken: (scope: "read" | "write", ttl: number) => Promise<{ plaintext: string }>;
  info: () => Promise<{ remote: string; defaultBranch: string; lastPushAt: string | null }>;
  readTree: (hash: string) => Promise<TreeEntry[] | null>;
  readCommit: (hash: string) => Promise<CommitMeta | null>;
  log: (options?: { ref?: string; limit?: number; offset?: number }) => Promise<CommitMeta[]>;
  readFile: (wanted: { ref: string; path: string }) => Promise<Blob | null>;
  /** The binding's handles hold a connection until they are released. */
  [Symbol.dispose]?: () => void;
};
export type RepoStorage = {
  create: (
    name: string,
    options?: { description?: string; setDefaultBranch?: string },
  ) => Promise<unknown>;
  get: (name: string) => Promise<RepoHandle>;
};
