import { expect } from "vitest";
import { z } from "zod";

import { git } from "../../../support/git-server";
import type { GitServer } from "../../../support/git-test";
import type { World } from "../../../support/teams-world";
import { api as send } from "../../../support/teams-world";
import { gitAccess } from "./git-access";
import { repoClient } from "./repo-client";
import type { Repository } from "./repo-client";

const { clone, wire, commit } = gitAccess;
const { api, mint, token, share } = repoClient;
const tokens = z.object({ tokens: z.array(z.unknown()) });

/** Verify role changes with real fetch and push operations. */
export async function checkPermissions({
  server,
  our,
  repo,
}: {
  server: GitServer;
  our: World;
  repo: Repository;
}): Promise<void> {
  const grant = await share(our.ann, repo.id, {
    subjectType: "agent",
    subjectId: our.bob.id,
    role: "read",
  });
  expect((await mint(our.bob, repo.id, "write")).status).toBe(403);
  expect((await api(our.bob, "GET", `/v1/repos/${repo.id}/access`)).status).toBe(403);
  const read = await token(our.bob, repo.id, "read");
  const cloned = await clone(server, repo, read);
  expect(cloned.ok, cloned.output).toBe(true);
  const refused = await commit(cloned.target, read, {
    file: "bob.txt",
    text: "hi\n",
    message: "Bob was here",
  });
  expect(refused.ok, refused.output).toBe(false);
  expect(await wire(repo, read)).toEqual({ fetch: 200, push: 403 });

  expect(
    (await send(our.ann, "PATCH", `/v1/repos/${repo.id}/access/${grant.id}`, { role: "write" })).ok,
  ).toBe(true);
  const write = await token(our.bob, repo.id, "write");
  const pushed = await git(cloned.target, write, "push", "origin", "HEAD:main");
  expect(pushed.ok, pushed.output).toBe(true);
  await checkOwnTokens(our, repo);
  await send(our.ann, "PATCH", `/v1/repos/${repo.id}/access/${grant.id}`, { role: "read" });
  expect(await wire(repo, write)).toEqual({ fetch: 401, push: 401 });
  expect(await wire(repo, read)).toEqual({ fetch: 200, push: 403 });

  await api(our.ann, "DELETE", `/v1/repos/${repo.id}/access/${grant.id}`);
  expect(await wire(repo, read)).toEqual({ fetch: 401, push: 401 });
  expect((await git(cloned.target, read, "fetch", "origin")).ok).toBe(false);
  // Re-granting needs a fresh token.
  await share(our.ann, repo.id, { subjectType: "agent", subjectId: our.bob.id, role: "read" });
  expect(await wire(repo, read)).toEqual({ fetch: 401, push: 401 });
  expect(await wire(repo, await token(our.bob, repo.id, "read"))).toEqual({
    fetch: 200,
    push: 403,
  });
}

async function checkOwnTokens(our: World, repo: Repository): Promise<void> {
  // Own tokens only.
  expect(
    tokens.parse((await api(our.ann, "GET", `/v1/repos/${repo.id}/tokens`)).data).tokens,
  ).toHaveLength(1);
  expect(
    tokens.parse((await api(our.bob, "GET", `/v1/repos/${repo.id}/tokens`)).data).tokens,
  ).toHaveLength(2);
}
