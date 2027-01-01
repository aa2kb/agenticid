import type { CommitMeta } from "./storage-types";

type Person = { name: string; email: string };

export type ApiCommit = {
  sha: string;
  message: string;
  author: Person;
  committer: Person;
  parents: string[];
  tree: string;
  authoredAt: number;
  committedAt: number;
};

/** A commit as the API shows it, with its times in milliseconds. */
export const shownCommit = ({ author, committer, ...commit }: CommitMeta): ApiCommit => ({
  sha: commit.hash,
  message: commit.message,
  author: { name: author.name, email: author.email },
  committer: { name: committer.name, email: committer.email },
  parents: commit.parents,
  tree: commit.treeHash,
  authoredAt: commit.authoredAt * 1000,
  committedAt: commit.committedAt * 1000,
});
