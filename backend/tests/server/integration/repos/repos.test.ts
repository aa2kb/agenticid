import { describe, expect, it as base, vi } from "vitest";

import { makeGitFolder, startGitServer } from "../../../support/git-test";
import { seedWorld } from "../../../support/teams-world";
import { checkActivity } from "./check-activity";
import { checkConsole } from "./check-console";
import { checkExpiration } from "./check-expiration";
import { checkHistory } from "./check-history";
import { checkMembership } from "./check-membership";
import { checkPermissions } from "./check-permissions";
import { checkStrangers } from "./check-strangers";
import { pushRepository } from "./push-repository";
import type { Repository } from "./repo-client";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../../support/clerk-backend")).clerkBackendMock(await original()),
);

/** Who is in each Clerk organization, by org id. */
const orgMembers = vi.hoisted(() => new Map<string, string[]>());
vi.mock("@/server/clerk-orgs", () => ({
  memberClerkIds: async (orgId: string) => orgMembers.get(orgId) ?? [],
}));
vi.mock("@/server/clerk/account-enabled", () => ({
  accountEnabled: async () => true,
}));
vi.mock("@/server/clerk/organization-ids-of", () => ({
  organizationIdsOf: async (clerkUserId: string) =>
    [...orgMembers].filter(([, ids]) => ids.includes(clerkUserId)).map(([org]) => org),
}));

const withFolder = base.extend("folder", { scope: "file" }, makeGitFolder);
const withServer = withFolder.extend("server", { scope: "file", auto: true }, startGitServer);
const withWorld = withServer.extend("our", { scope: "file", auto: true }, () => seedWorld());
const it = withWorld.extend("other", { scope: "file", auto: true }, async () => seedWorld());

describe("a repository and real Git", () => {
  let repo: Repository;
  let owner: string;
  it("starts private, and works with the owner's own token", async ({ server, our }) => {
    expect.hasAssertions();
    ({ repo, owner } = await pushRepository({ server, our }));
  }, 60_000);
  it("shows the branches, files and commits that were pushed", async ({ our }) => {
    expect.hasAssertions();
    await checkHistory({ our, repo });
  });
  it("refuses strangers and the tokens of others", async ({ server, our, other }) => {
    expect.hasAssertions();
    await checkStrangers({ server, our, other, repo });
  }, 60_000);
  it("lets Read fetch and Write push, and ends removed access", async ({ server, our }) => {
    expect.hasAssertions();
    await checkPermissions({ server, our, repo });
  }, 60_000);
  it("keeps tokens while a grant covers them, through team changes", async ({ our }) => {
    expect.hasAssertions();
    await checkMembership({ our, repo });
  }, 60_000);
  it("expires and revokes tokens, and keeps their values out of records", async ({ our }) => {
    expect.hasAssertions();
    await checkExpiration({ our, repo, owner });
  });
  it("shows each viewer their own part of the activity", async ({ our, other }) => {
    expect.hasAssertions();
    await checkActivity({ our, other, repo });
  });
});

describe("a signed-in person in the console", () => {
  it("owns and shares repositories until they leave", async ({ server, our }) => {
    expect.hasAssertions();
    await checkConsole(server, our, orgMembers);
  }, 60_000);
});
