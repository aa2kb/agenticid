import { ApiProblem, notFound } from "../api/problem";
import { decodeUtf8 } from "../decode-utf8";
import { unsatisfiable } from "../drive/deliver";
/** Reading a repository: branches, files, one file, commits. Read access is enough for all of it. */
import { parseRange } from "../drive/store";
import { logFailure } from "../log-failure";
import { openRepo } from "./access";
import type { RepoRow, Who } from "./access";
import { storageFailed, withRepo } from "./backend";
import type { CommitMeta, RepoHandle, TreeEntry } from "./backend";

const SHA = /^[0-9a-f]{40}$/;
/** A file larger than this is described but not returned: clone to read it. */
export const FILE_LIMIT = 1024 * 1024;
/** How far back the file list looks for each entry's last commit, and how many commits it counts. */
const HISTORY_SCAN = 50;
const COUNT_CAP = 1000;

export type ApiCommit = {
  sha: string;
  message: string;
  author: { name: string; email: string };
  committer: { name: string; email: string };
  parents: string[];
  tree: string;
  authoredAt: number;
  committedAt: number;
};
const commitOf = (c: CommitMeta): ApiCommit => ({
  sha: c.hash,
  message: c.message,
  author: { name: c.author.name, email: c.author.email },
  committer: { name: c.committer.name, email: c.committer.email },
  parents: c.parents,
  tree: c.treeHash,
  authoredAt: c.authoredAt * 1000,
  committedAt: c.committedAt * 1000,
});

export type Branch = { name: string; sha: string; default: boolean };

/** The `refs/heads/*` of a smart-HTTP ref advertisement (pkt-lines: four hex digits of length, then the line). */
export function parseBranches(bytes: Uint8Array): { name: string; sha: string }[] {
  const text = new TextDecoder();
  const out: { name: string; sha: string }[] = [];
  for (let at = 0; at + 4 <= bytes.length;) {
    const length = Number.parseInt(text.decode(bytes.subarray(at, at + 4)), 16);
    if (!Number.isFinite(length)) break;
    if (length < 4) {
      at += 4;
      continue;
    }
    const line = text
      .decode(bytes.subarray(at + 4, at + length))
      .split("\0")[0]!
      .trim();
    const [sha, ref] = line.split(" ");
    if (sha && SHA.test(sha) && ref?.startsWith("refs/heads/")) {
      out.push({ name: ref.slice("refs/heads/".length), sha });
    }
    at += length;
  }
  return out;
}

async function advertised(repoId: string): Promise<{ name: string; sha: string }[]> {
  return withRepo(repoId, async (handle) => {
    const [{ remote }, { plaintext }] = await Promise.all([
      handle.info(),
      handle.createToken("read", 60),
    ]);
    const answer = await fetch(`${remote}/info/refs?service=git-upload-pack`, {
      headers: { authorization: `Bearer ${plaintext}` },
    });
    if (!answer.ok) throw storageFailed(new Error(`ref advertisement answered ${answer.status}`));
    return parseBranches(new Uint8Array(await answer.arrayBuffer()));
  });
}

export async function branches(who: Who, repoId: string): Promise<Branch[]> {
  const { repo } = await openRepo(who, repoId);
  const found = await advertised(repo.id);
  return found
    .map((b) => ({ ...b, default: b.name === repo.defaultBranch }))
    .sort((a, b) => Number(b.default) - Number(a.default) || a.name.localeCompare(b.name));
}

const noSuchRef = () => new ApiProblem(404, "ref_not_found", "No such branch or commit");

/** The commits from `ref`, newest first. An empty default branch is an empty list; any other unknown ref is a 404. */
async function history(
  handle: RepoHandle,
  repo: RepoRow,
  ref: string | undefined,
  limit: number,
  offset = 0,
): Promise<CommitMeta[]> {
  const found = await handle.log({ ref: ref || repo.defaultBranch, limit, offset });
  if (found.length === 0 && offset === 0 && ref && ref !== repo.defaultBranch) throw noSuchRef();
  return found;
}

const segments = (path: string | undefined): string[] => {
  const parts = (path ?? "").split("/").filter(Boolean);
  if (parts.some((p) => p === "." || p === "..")) {
    throw new ApiProblem(422, "invalid_path", "The path cannot contain . or ..");
  }
  return parts;
};

export type FileEntry = {
  name: string;
  path: string;
  type: "folder" | "file" | "symlink" | "submodule";
  sha: string;
  lastCommit: { sha: string; message: string; author: string; authoredAt: number } | null;
};

const KIND: Record<TreeEntry["type"], FileEntry["type"]> = {
  tree: "folder",
  blob: "file",
  exec: "file",
  symlink: "symlink",
  gitlink: "submodule",
};

export async function files(
  who: Who,
  repoId: string,
  query: { ref?: string | undefined; path?: string | undefined },
) {
  const { repo } = await openRepo(who, repoId);
  const parts = segments(query.path);
  const path = parts.join("/");
  const ref = query.ref || repo.defaultBranch;
  return withRepo(repo.id, async (handle) => {
    const commits = await history(handle, repo, query.ref, COUNT_CAP);
    if (commits.length === 0) {
      if (parts.length > 0) throw notFound();
      return {
        ref,
        path,
        commit: null as ApiCommit | null,
        commitCount: 0,
        entries: [] as FileEntry[],
      };
    }
    const trees = new Map<string, Promise<TreeEntry[]>>();
    const tree = (hash: string): Promise<TreeEntry[]> => {
      let found = trees.get(hash);
      if (!found) trees.set(hash, (found = handle.readTree(hash).then((t) => t ?? [])));
      return found;
    };
    const folder = async (commit: CommitMeta): Promise<TreeEntry[] | null> => {
      let entries = await tree(commit.treeHash);
      for (const part of parts) {
        const next = entries.find((e) => e.name === part && e.type === "tree");
        if (!next) return null;
        entries = await tree(next.hash);
      }
      return entries;
    };
    const top = await folder(commits[0]!);
    if (!top) throw new ApiProblem(404, "not_found", "No such folder");

    // The newest commit in which each entry differs from the commit before it.
    const last = new Map<string, CommitMeta>();
    let pending = [...top];
    for (let i = 0; i < Math.min(commits.length, HISTORY_SCAN) && pending.length > 0; i += 1) {
      const commit = commits[i]!;
      const older = commits[i + 1];
      if (!older) {
        if (commit.parents.length === 0) for (const e of pending) last.set(e.name, commit);
        break;
      }
      const before = new Map(
        (older.treeHash === commit.treeHash ? await folder(commit) : await folder(older))?.map(
          (e) => [e.name, `${e.mode} ${e.hash}`],
        ),
      );
      pending = pending.filter((e) => {
        if (before.get(e.name) === `${e.mode} ${e.hash}`) return true;
        last.set(e.name, commit);
        return false;
      });
    }

    const entries: FileEntry[] = top
      .map((e) => {
        const c = last.get(e.name);
        return {
          name: e.name,
          path: path ? `${path}/${e.name}` : e.name,
          type: KIND[e.type],
          sha: e.hash,
          lastCommit: c
            ? {
                sha: c.hash,
                message: c.message.split("\n")[0]!,
                author: c.author.name,
                authoredAt: c.authoredAt * 1000,
              }
            : null,
        };
      })
      .sort(
        (a, b) =>
          Number(b.type === "folder") - Number(a.type === "folder") || a.name.localeCompare(b.name),
      );
    return { ref, path, commit: commitOf(commits[0]!), commitCount: commits.length, entries };
  });
}

const base64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x80_00) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x80_00));
  }
  return btoa(binary);
};

export function encodeFile(bytes: Uint8Array): { encoding: "utf-8" | "base64"; content: string } {
  const text = bytes.includes(0) ? null : decodeUtf8(bytes, { keepMark: true });
  return text === null
    ? { encoding: "base64", content: base64(bytes) }
    : { encoding: "utf-8", content: text };
}

async function openFile(
  who: Who,
  repoId: string,
  query: { ref?: string | undefined; path: string },
) {
  const { repo } = await openRepo(who, repoId);
  const path = segments(query.path).join("/");
  if (!path) throw new ApiProblem(422, "invalid_path", "Say which file (?path=)");
  return withRepo(repo.id, async (handle) => {
    const [commit] = await history(handle, repo, query.ref, 1);
    const blob = commit && (await handle.readFile({ ref: commit.hash, path }));
    if (!commit || !blob) throw new ApiProblem(404, "not_found", "No such file");
    return { path, commit, repo, blob };
  });
}

export async function fileContent(
  who: Who,
  repoId: string,
  query: { ref?: string | undefined; path: string },
  header?: string,
): Promise<Response> {
  const { path, blob } = await openFile(who, repoId, query);
  const range = parseRange(header, blob.size);
  if (range === "invalid") return unsatisfiable(blob.size);
  const part = range ? blob.slice(range.start, range.end + 1) : blob;
  const filename = path
    .split("/")
    .pop()!
    .replaceAll(/[^a-zA-Z0-9._ -]/g, "_");
  const headers = new Headers({
    "content-type": "application/octet-stream",
    "content-disposition": `attachment; filename="${filename}"`,
    "cache-control": "private, no-store",
    "content-security-policy": "default-src 'none'; sandbox",
    "x-content-type-options": "nosniff",
    "content-length": String(part.size),
    "accept-ranges": "bytes",
  });
  if (range) {
    headers.set("content-range", `bytes ${range.start}-${range.end}/${blob.size}`);
  }
  return new Response(part.stream(), { status: range ? 206 : 200, headers });
}

export async function readFile(
  who: Who,
  repoId: string,
  query: { ref?: string | undefined; path: string },
) {
  const { blob, commit, repo, path } = await openFile(who, repoId, query);
  const truncated = blob.size > FILE_LIMIT;
  const body = truncated
    ? { encoding: "utf-8" as const, content: null as string | null }
    : encodeFile(new Uint8Array(await blob.arrayBuffer()));
  return {
    path,
    ref: query.ref || repo.defaultBranch,
    commit: commit.hash,
    size: blob.size,
    truncated,
    ...body,
  };
}

export async function listCommits(
  who: Who,
  repoId: string,
  query: { ref?: string | undefined; limit?: number | undefined; offset?: number | undefined },
): Promise<{ ref: string; commits: ApiCommit[]; next: number | null }> {
  const { repo } = await openRepo(who, repoId);
  const limit = Math.min(Math.max(query.limit ?? 30, 1), 100);
  const offset = Math.max(query.offset ?? 0, 0);
  return withRepo(repo.id, async (handle) => {
    const found = await history(handle, repo, query.ref, limit + 1, offset);
    return {
      ref: query.ref || repo.defaultBranch,
      commits: found.slice(0, limit).map(commitOf),
      next: found.length > limit ? offset + limit : null,
    };
  });
}

export type Change = { path: string; change: "added" | "modified" | "deleted" };
/** A commit lists at most this many changed paths. */
const CHANGE_CAP = 300;

/** The paths that differ between two trees. A subtree with the same hash is not read. */
async function changed(
  handle: RepoHandle,
  after: string | null,
  before: string | null,
  prefix: string,
  out: Change[],
): Promise<void> {
  const read = async (hash: string | null): Promise<Map<string, TreeEntry>> =>
    new Map((hash ? ((await handle.readTree(hash)) ?? []) : []).map((e) => [e.name, e]));
  const [now, then] = await Promise.all([read(after), read(before)]);
  for (const name of [...new Set([...now.keys(), ...then.keys()])].sort()) {
    if (out.length > CHANGE_CAP) return;
    const a = now.get(name);
    const b = then.get(name);
    if (a && b && a.hash === b.hash && a.mode === b.mode) continue;
    const path = `${prefix}${name}`;
    const folders = [
      a?.type === "tree" ? a.hash : null,
      b?.type === "tree" ? b.hash : null,
    ] as const;
    const fileNow = a && a.type !== "tree";
    const fileThen = b && b.type !== "tree";
    if (fileNow || fileThen) {
      out.push({ path, change: fileNow && fileThen ? "modified" : fileNow ? "added" : "deleted" });
    }
    if (folders[0] || folders[1]) await changed(handle, folders[0], folders[1], `${path}/`, out);
  }
}

export async function getCommit(
  who: Who,
  repoId: string,
  sha: string,
): Promise<ApiCommit & { changes: Change[]; changesTruncated: boolean }> {
  const { repo } = await openRepo(who, repoId);
  if (!SHA.test(sha)) throw new ApiProblem(404, "not_found", "No such commit");
  return withRepo(repo.id, async (handle) => {
    // A hash that names a tree or a file is not a commit either.
    const found = await handle.readCommit(sha).catch(logFailure("No commit has the hash"));
    if (!found) throw new ApiProblem(404, "not_found", "No such commit");
    // Against the first parent: for a merge, that is what it brought into the branch.
    const parent = found.parents[0] ? await handle.readCommit(found.parents[0]) : null;
    const changes: Change[] = [];
    await changed(handle, found.treeHash, parent?.treeHash ?? null, "", changes);
    return {
      ...commitOf(found),
      changes: changes.slice(0, CHANGE_CAP),
      changesTruncated: changes.length > CHANGE_CAP,
    };
  });
}
