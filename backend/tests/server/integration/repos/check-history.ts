import { expect } from "vitest";
import { z } from "zod";

import type { World } from "../../../support/teams-world";
import { repoClient } from "./repo-client";
import type { Repository } from "./repo-client";

const { api } = repoClient;
const record = z.record(z.string(), z.unknown());
const branchList = z.object({ branches: z.array(record) });
const fileList = z.object({
  entries: z.array(z.object({ name: z.string(), lastCommit: z.object({ message: z.string() }) })),
  commitCount: z.number(),
});
const file = z.object({ file: z.looseObject({ encoding: z.string() }) });
const summary = z.object({ message: z.string(), sha: z.string() });
const commitList = z.object({ commits: z.tuple([summary]).rest(summary), next: z.number() });
const commitDetail = z.object({ commit: z.looseObject({ author: record }) });

/** Verify the repository shows the branches, files and commits that were pushed. */
export async function checkHistory({ our, repo }: { our: World; repo: Repository }): Promise<void> {
  const branches = branchList.parse(
    (await api(our.ann, "GET", `/v1/repos/${repo.id}/branches`)).data,
  ).branches;
  expect(branches).toMatchObject([{ name: "main", default: true }]);
  const files = fileList.parse((await api(our.ann, "GET", `/v1/repos/${repo.id}/files`)).data);
  expect(files.entries.map((entry) => [entry.name, entry.lastCommit.message])).toEqual([
    ["README.md", "Add README"],
    ["sync.ts", "Add sync"],
  ]);
  expect(files.commitCount).toBe(2);
  const readme = file.parse(
    (await api(our.ann, "GET", `/v1/repos/${repo.id}/file?path=README.md`)).data,
  ).file;
  expect(readme.encoding).toMatch(/^utf-8$/u);
  expect(readme).toMatchObject({
    content: "# Warehouse sync\n",
    truncated: false,
  });
  const commits = commitList.parse(
    (await api(our.ann, "GET", `/v1/repos/${repo.id}/commits?limit=1`)).data,
  );
  expect(commits.commits.map((commit) => commit.message.trim())).toEqual(["Add sync"]);
  expect(commits.next).toBe(1);
  expect(
    commitDetail.parse(
      (await api(our.ann, "GET", `/v1/repos/${repo.id}/commits/${commits.commits[0].sha}`)).data,
    ).commit.author,
  ).toMatchObject({ name: "Test Author" });
  expect(
    commitDetail.parse(
      (await api(our.ann, "GET", `/v1/repos/${repo.id}/commits/${commits.commits[0].sha}`)).data,
    ).commit,
  ).toMatchObject({ changes: [{ path: "sync.ts", change: "added" }], changesTruncated: false });
  expect((await api(our.ann, "GET", `/v1/repos/${repo.id}/file?path=nope`)).status).toBe(404);
  expect((await api(our.ann, "GET", `/v1/repos/${repo.id}/files?ref=nope`)).code).toBe(
    "ref_not_found",
  );
}
