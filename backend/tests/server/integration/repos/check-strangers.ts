import { expect } from "vitest";

import { request } from "../../../support/app";
import type { GitServer } from "../../../support/git-test";
import type { World } from "../../../support/teams-world";
import { api as send } from "../../../support/teams-world";
import { gitAccess } from "./git-access";
import { repoClient } from "./repo-client";
import type { Repository } from "./repo-client";

const { clone, wire } = gitAccess;
const { api, mint, newRepo, token } = repoClient;

/** Verify the repository refuses strangers and the tokens of others. */
export async function checkStrangers({
  server,
  our,
  other,
  repo,
}: {
  server: GitServer;
  our: World;
  other: World;
  repo: Repository;
}): Promise<void> {
  expect((await clone(server, repo, null)).ok).toBe(false);
  expect((await clone(server, repo, "ia_git_made-up")).ok).toBe(false);
  const unsigned = await request(
    `/git/${repo.id}/${repo.name}.git/info/refs?service=git-upload-pack`,
  );
  expect([unsigned.status, unsigned.headers.get("www-authenticate")]).toEqual([
    401,
    'Basic realm="AgenticID Git"',
  ]);

  const mine = await newRepo(our.bob, "bobs");
  const bobs = await token(our.bob, mine.id, "write");
  expect(await wire(repo, bobs)).toEqual({ fetch: 404, push: 404 });
  expect((await clone(server, repo, bobs)).ok).toBe(false);

  for (const outsider of [our.bob, other.ann, other.boss]) {
    expect((await api(outsider, "GET", `/v1/repos/${repo.id}`)).status).toBe(404);
    expect((await mint(outsider, repo.id, "read")).status).toBe(404);
    expect((await api(outsider, "GET", `/v1/repos/${repo.id}/files`)).status).toBe(404);
    expect((await api(outsider, "GET", `/v1/repos/${repo.id}/activity`)).status).toBe(404);
  }
  // A manager's key administers agents, not other people's repositories.
  expect((await api(our.boss, "GET", `/v1/repos/${repo.id}`)).status).toBe(404);
  expect(
    (
      await send(our.ann, "POST", `/v1/repos/${repo.id}/access`, {
        subjectType: "agent",
        subjectId: other.bob.id,
        role: "read",
      })
    ).status,
  ).toBe(422);
}
