import type { CommitMeta, TreeEntry } from "./storage-types";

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

function summary(commit: CommitMeta): FileEntry["lastCommit"] {
  const [subject = ""] = commit.message.split("\n", 1);
  return {
    sha: commit.hash,
    message: subject,
    author: commit.author.name,
    authoredAt: commit.authoredAt * 1000,
  };
}

/** One line of a file list. `folder` is the path it is in, empty for the root; `commit` its last change, when known. */
export const fileEntry = (
  folder: string,
  entry: TreeEntry,
  commit: CommitMeta | undefined,
): FileEntry => ({
  name: entry.name,
  path: folder === "" ? entry.name : `${folder}/${entry.name}`,
  type: KIND[entry.type],
  sha: entry.hash,
  lastCommit: commit ? summary(commit) : null,
});
