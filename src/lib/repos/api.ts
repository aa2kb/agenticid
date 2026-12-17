/** The browser's side of the Repositories API: the console routes under /api/repos, acting as the signed-in person. */
import type { Access } from "@/server/repos/grants";
import type { ApiCommit, Branch, FileEntry } from "@/server/repos/content";
import type { ApiRepo } from "@/server/repos/repos";
import type { GitToken } from "@/server/repos/tokens";

export type { Access, ApiCommit, ApiRepo, Branch, FileEntry, GitToken };
export type Identity = ApiRepo["owner"];
export type SubjectType = Access["subject"]["type"];
export type GrantRole = Access["role"];
export type Listing = { ref: string; path: string; commit: ApiCommit | null; commitCount: number; entries: FileEntry[] };
export type FileContent = { path: string; ref: string; commit: string; size: number; truncated: boolean; encoding: "utf-8" | "base64"; content: string | null };
export type CommitDetail = ApiCommit & { changes: { path: string; change: "added" | "modified" | "deleted" }[]; changesTruncated: boolean };
export type CommitPage = { ref: string; commits: ApiCommit[]; next: number | null };
export type AccessList = { owner: Identity; access: Access[] };
export type Candidates = {
  agents: { id: string; name: string; slug: string }[];
  teams: { id: string; name: string; kind: "custom" | "all_agents" }[];
  people: { id: string; name: string; email: string }[];
};
export type Connection = { cloneUrl: string; url: string; defaultBranch: string; username: string; commands: { clone: string; cloneWithToken: string }; tokenScopes: GrantRole[] };
export type RepoEvent = { id: string; action: string; title: string; at: string; actor: Identity; subject: Identity | null; detail: string };

export class RepoError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const MESSAGES: Record<string, string> = {
  repos_unavailable: "Repositories aren't switched on here yet.",
  repo_storage_unavailable: "Git storage didn't answer. Nothing was lost. Try again in a minute.",
};

export const errorText = (error: unknown): string => (error instanceof Error ? error.message : "Something went wrong.");

async function fail(response: Response): Promise<never> {
  let code = "error";
  let message = `Request failed (${response.status})`;
  try {
    const body = (await response.json()) as { error?: { code?: string; message?: string } };
    code = body.error?.code ?? code;
    message = body.error?.message ?? message;
  } catch {
    // Not JSON: keep the generic text.
  }
  // The plain sentence is the message itself, so every loader and form shows it.
  throw new RepoError(response.status, code, MESSAGES[code] ?? message);
}

type Query = Record<string, string | number | null | undefined>;

async function request<T>(path: string, init: { method?: string; body?: unknown; query?: Query; signal?: AbortSignal } = {}): Promise<T> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(init.query ?? {})) if (value !== null && value !== undefined && value !== "") params.set(key, String(value));
  const response = await fetch(`/api/repos${path}${params.size ? `?${params}` : ""}`, {
    method: init.method ?? "GET",
    credentials: "same-origin",
    headers: init.body === undefined ? undefined : { "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: init.signal,
  });
  if (!response.ok) return fail(response);
  return (await response.json()) as T;
}

const id = encodeURIComponent;

export const repoApi = {
  list: (signal?: AbortSignal) => request<{ repositories: ApiRepo[] }>("", { signal }).then((r) => r.repositories),
  create: (body: { name: string; description?: string }) => request<{ repository: ApiRepo }>("", { method: "POST", body }).then((r) => r.repository),
  get: (repoId: string, signal?: AbortSignal) => request<{ repository: ApiRepo }>(`/${id(repoId)}`, { signal }).then((r) => r.repository),
  connection: (repoId: string, signal?: AbortSignal) => request<{ connection: Connection }>(`/${id(repoId)}/connection`, { signal }).then((r) => r.connection),
  branches: (repoId: string, signal?: AbortSignal) => request<{ branches: Branch[] }>(`/${id(repoId)}/branches`, { signal }).then((r) => r.branches),
  files: (repoId: string, query: { ref?: string; path?: string }, signal?: AbortSignal) => request<Listing>(`/${id(repoId)}/files`, { query, signal }),
  file: (repoId: string, query: { ref?: string; path: string }, signal?: AbortSignal) => request<{ file: FileContent }>(`/${id(repoId)}/file`, { query, signal }).then((r) => r.file),
  commit: (repoId: string, sha: string, signal?: AbortSignal) => request<{ commit: CommitDetail }>(`/${id(repoId)}/commits/${id(sha)}`, { signal }).then((answer) => answer.commit),
  commits: (repoId: string, query: { ref?: string; offset?: number; limit?: number }, signal?: AbortSignal) => request<CommitPage>(`/${id(repoId)}/commits`, { query, signal }),
  access: (repoId: string, signal?: AbortSignal) => request<AccessList>(`/${id(repoId)}/access`, { signal }),
  candidates: (repoId: string, signal?: AbortSignal) => request<Candidates>(`/${id(repoId)}/access/candidates`, { signal }),
  share: (repoId: string, body: { subjectType: SubjectType; subjectId: string; role: GrantRole }) => request<{ grant: Access }>(`/${id(repoId)}/access`, { method: "POST", body }),
  updateAccess: (repoId: string, grantId: string, body: { role: GrantRole }) => request<{ grant: Access }>(`/${id(repoId)}/access/${id(grantId)}`, { method: "PATCH", body }),
  removeAccess: (repoId: string, grantId: string) => request<unknown>(`/${id(repoId)}/access/${id(grantId)}`, { method: "DELETE" }),
  tokens: (repoId: string, signal?: AbortSignal) => request<{ tokens: GitToken[] }>(`/${id(repoId)}/tokens`, { signal }).then((r) => r.tokens),
  createToken: (repoId: string, body: { scope: GrantRole; expiresIn: number }) => request<{ token: GitToken; secret: string }>(`/${id(repoId)}/tokens`, { method: "POST", body }),
  revokeToken: (repoId: string, tokenId: string) => request<unknown>(`/${id(repoId)}/tokens/${id(tokenId)}`, { method: "DELETE" }),
  activity: (repoId: string, query: { cursor?: string | null }, signal?: AbortSignal) => request<{ events: RepoEvent[]; next: string | null }>(`/${id(repoId)}/activity`, { query, signal }),
};
