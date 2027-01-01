import { expect } from "vitest";
import { z } from "zod";

import { TEST_ORIGIN } from "../../../support/app";
import { git } from "../../../support/git-server";
import type { GitServer } from "../../../support/git-test";
import type { World } from "../../../support/teams-world";
import { gitAccess } from "./git-access";
import { repoClient } from "./repo-client";
import type { Repository } from "./repo-client";

const { clone, commit } = gitAccess;
const { api, newRepo, token } = repoClient;
const view = z.object({ repository: z.record(z.string(), z.unknown()) });

/** Create a private repository and push two commits with the owner’s token. */
export async function pushRepository({
  server,
  our,
}: {
  server: GitServer;
  our: World;
}): Promise<{ repo: Repository; owner: string }> {
  const repo = await newRepo(our.ann, "warehouse-sync");
  expect(
    view.parse((await api(our.ann, "GET", `/v1/repos/${repo.id}`)).data).repository,
  ).toMatchObject({
    role: "owner",
    shared: false,
    defaultBranch: "main",
    url: `https://app.agenticid.cloud/repositories/${repo.id}`,
    cloneUrl: `${TEST_ORIGIN}/git/${repo.id}/warehouse-sync.git`,
  });
  expect((await api(our.bob, "GET", `/v1/repos/${repo.id}`)).status).toBe(404);
  expect((await api(our.ann, "GET", `/v1/repos/${repo.id}/files`)).data).toMatchObject({
    commit: null,
    commitCount: 0,
    entries: [],
  });

  const owner = await token(our.ann, repo.id, "write");
  const first = await clone(server, repo, owner);
  expect(first.ok, first.output).toBe(true);
  const work = first.target;
  await git(work, owner, "checkout", "-B", "main");
  const pushed = await commit(work, owner, {
    file: "README.md",
    text: "# Warehouse sync\n",
    message: "Add README",
  });
  expect(pushed.ok, pushed.output).toBe(true);

  const second = await clone(server, repo, owner);
  expect(second.ok, second.output).toBe(true);
  const more = await commit(work, owner, {
    file: "sync.ts",
    text: "export const sync = 1;\n",
    message: "Add sync",
  });
  expect(more.ok, more.output).toBe(true);
  await checkPull(second.target, owner);
  return { repo, owner };
}

async function checkPull(target: string, owner: string): Promise<void> {
  const fetched = await git(target, owner, "fetch", "origin");
  expect(fetched.ok, fetched.output).toBe(true);
  const pulled = await git(target, owner, "pull", "--ff-only", "origin", "main");
  expect(pulled.ok, pulled.output).toBe(true);
  expect((await git(target, owner, "log", "--format=%s")).output).toBe("Add sync\nAdd README\n");
}
