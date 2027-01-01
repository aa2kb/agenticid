import { expect, it } from "vitest";

import { lastChanges } from "./last-changes";
import type { CommitMeta, TreeEntry } from "./storage-types";

const person = { name: "Ada", email: "ada@example.com" };

const commit = (hash: string, parents: string[]): CommitMeta => ({
  hash,
  treeHash: `tree-${hash}`,
  message: hash,
  author: person,
  committer: person,
  parents,
  authoredAt: 1,
  committedAt: 1,
});

const file = (name: string, hash: string): TreeEntry => ({
  name,
  hash,
  mode: "100644",
  type: "blob",
});

const first = commit("first", []);
const second = commit("second", ["first"]);
const third = commit("third", ["second"]);
const now = [file("a.md", "a2"), file("b.md", "b1"), file("c.md", "c1")];
const folders: ReadonlyMap<string, TreeEntry[]> = new Map([
  ["third", now],
  ["second", [file("a.md", "a1"), file("b.md", "b1"), file("c.md", "c1")]],
  ["first", [file("a.md", "a1"), file("b.md", "b1")]],
]);
const readFolder = async ({ hash }: CommitMeta): Promise<TreeEntry[] | null> =>
  folders.get(hash) ?? null;

it("names the commit that last changed each entry", async () => {
  const last = await lastChanges([third, second, first], now, readFolder);
  expect([...last].map(([name, { hash }]) => [name, hash])).toEqual([
    ["a.md", "third"],
    ["c.md", "second"],
    ["b.md", "first"],
  ]);
});

it("leaves out what changed before the commits it was given", async () => {
  const last = await lastChanges([third, second], now, readFolder);
  expect([...last.keys()]).toEqual(["a.md"]);
});
