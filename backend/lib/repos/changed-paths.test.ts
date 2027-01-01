import { expect, it } from "vitest";

import { changedPaths } from "./changed-paths";
import type { RepoHandle, TreeEntry } from "./storage-types";

const entry = (name: string, hash: string, type: TreeEntry["type"] = "blob"): TreeEntry => ({
  name,
  hash,
  type,
  mode: type === "tree" ? "40000" : "100644",
});

function handleOf(trees: Record<string, TreeEntry[]>): RepoHandle {
  const unused = async (): Promise<never> => {
    throw new Error("not used");
  };
  return {
    createToken: unused,
    info: unused,
    readCommit: unused,
    log: unused,
    readFile: unused,
    readTree: async (hash) => {
      const found = trees[hash];
      if (!found) throw new Error(`${hash} was read`);
      return found;
    },
  };
}

it("lists what was added, modified and deleted, without reading a folder that is the same", async () => {
  const handle = handleOf({
    before: [entry("a.md", "a1"), entry("docs", "docs", "tree"), entry("src", "src1", "tree")],
    after: [entry("b.md", "b1"), entry("docs", "docs", "tree"), entry("src", "src2", "tree")],
    src1: [entry("x.ts", "x1")],
    src2: [entry("x.ts", "x2")],
  });
  expect(await changedPaths(handle, "after", "before")).toEqual({
    changes: [
      { path: "a.md", change: "deleted" },
      { path: "b.md", change: "added" },
      { path: "src/x.ts", change: "modified" },
    ],
    changesTruncated: false,
  });
});

it("shows a file that became a folder as both", async () => {
  const handle = handleOf({
    before: [entry("docs", "file")],
    after: [entry("docs", "folder", "tree")],
    folder: [entry("a.md", "a1")],
  });
  const { changes } = await changedPaths(handle, "after", "before");
  expect(changes).toEqual([
    { path: "docs", change: "deleted" },
    { path: "docs/a.md", change: "added" },
  ]);
});

it("stops at 300 paths and says so", async () => {
  const files = Array.from({ length: 400 }, (_, index) => entry(`${index}.md`, "a1"));
  const found = await changedPaths(handleOf({ after: files }), "after", null);
  expect(found.changes).toHaveLength(300);
  expect(found.changesTruncated).toBe(true);
});
