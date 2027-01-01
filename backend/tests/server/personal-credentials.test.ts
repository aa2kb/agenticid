import { ClerkAPIResponseError } from "@clerk/backend/errors";
import { apiKeys, repos, repoTokens, users, workspaces } from "@schema";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { createToken } from "@/server/repos/create-token";
import { gitResponse } from "@/server/repos/git";
import type { GitToken } from "@/server/repos/shown-token";
import { userForSession } from "@/server/users";

import { request } from "../support/app";
import { sessionToken } from "../support/clerk";
import type { World } from "../support/teams-world";
import { api, cli, seedWorld } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
const identity = vi.hoisted(() => ({ account: vi.fn(), memberships: vi.fn() }));
vi.mock("@clerk/backend", async (original) => {
  const sdk = (await import("../support/clerk-backend")).clerkBackendMock(await original());
  return {
    ...sdk,
    createClerkClient: (args: Parameters<typeof sdk.createClerkClient>[0]) => ({
      ...sdk.createClerkClient(args),
      users: { getUser: identity.account, getOrganizationMembershipList: identity.memberships },
    }),
  };
});
vi.mock("@/server/repos/backend", async (original) => ({
  ...(await original<typeof import("@/server/repos/backend")>()),
  withRepo: (_id: string, run: (handle: unknown) => unknown) =>
    run({
      info: async () => ({ remote: "https://storage.invalid" }),
      createToken: async () => ({ plaintext: "fixture" }),
    }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

async function person(prepared?: World) {
  const world = prepared ?? (await seedWorld());
  const id = world.workspaceId.replace("ws_", "rp_");
  const orgId = `org_${id}`;
  const clerkUserId = `user_${id}`;
  const email = `${id}@example.test`;
  const claims = { email, orgId, clerkUserId, firstName: "", lastName: "", orgRole: "org:member" };
  const user = (await userForSession(claims))!;
  await db
    .update(workspaces)
    .set({ clerkOrgId: orgId })
    .where(eq(workspaces.id, world.workspaceId));
  const now = new Date();
  await db.insert(repos).values({
    id,
    name: "demo",
    nameKey: "demo",
    workspaceId: world.workspaceId,
    ownerType: "user",
    ownerId: user.id,
    createdAt: now,
    updatedAt: now,
  });
  const mint = (): Promise<{ token: GitToken; secret: string }> =>
    createToken({ type: "user", id: user.id, workspaceId: world.workspaceId }, id, {
      scope: "read",
    });
  const token = await mint();
  identity.account.mockResolvedValue({ id: clerkUserId, banned: false });
  identity.memberships.mockResolvedValue({ data: [{ organization: { id: orgId } }] });
  const upstream = vi.fn(async () => new Response("fixture"));
  vi.stubGlobal("fetch", upstream);
  const read = async (secret = token.secret): Promise<number> =>
    (
      await gitResponse(
        new Request(`https://example.test/git/${id}/demo.git/info/refs?service=git-upload-pack`, {
          headers: { authorization: `Bearer ${secret}` },
        }),
      )
    ).status;
  return { read, mint, user, claims, id, token, world, upstream };
}

describe("personal credentials", () => {
  let worlds: Record<"deleted" | "banned", World>;

  beforeAll(async () => {
    worlds = { deleted: await seedWorld(), banned: await seedWorld() };
  });

  it.each(["deleted", "banned"] as const)(
    "refuses Git access for a %s person even with lingering organization membership",
    async (state) => {
      const { read, mint, claims, user, id, upstream } = await person(worlds[state]);
      const second = await mint();
      expect(await read()).toBe(200);
      if (state === "deleted") {
        identity.account.mockRejectedValue(
          new ClerkAPIResponseError("gone", {
            status: 404,
            data: [{ code: "resource_not_found", message: "No such user" }],
          }),
        );
      } else identity.account.mockResolvedValue({ id: claims.clerkUserId, banned: true });
      expect(await read()).toBe(401);
      identity.account.mockResolvedValue({ id: claims.clerkUserId, banned: false });
      expect(await read()).toBe(401);
      expect(await read(second.secret)).toBe(401);
      expect(upstream).toHaveBeenCalledTimes(1);
      expect(await db.select().from(users).where(eq(users.id, user.id))).toHaveLength(1);
      expect(await db.select().from(repos).where(eq(repos.id, id))).toHaveLength(1);
      const rows = await db.select().from(repoTokens).where(eq(repoTokens.ownerId, user.id));
      expect(rows).toHaveLength(2);
      expect(rows.every((r) => r.revokedAt)).toBe(true);
    },
  );
});

describe("credential outages and identity checks", () => {
  it("keeps verified access during a Clerk outage but still checks local revocation", async () => {
    const { read, token } = await person();
    expect(await read()).toBe(200);
    identity.account.mockRejectedValue(
      new ClerkAPIResponseError("unavailable", { status: 503, data: [] }),
    );
    identity.memberships.mockRejectedValue(new TypeError("fetch failed"));
    expect(await read()).toBe(200);
    const transport = new ClerkAPIResponseError("network", {
      status: 0,
      data: [{ code: "unexpected_error", message: "fetch failed" }],
    });
    Reflect.deleteProperty(transport, "status");
    identity.account.mockRejectedValue(transport);
    expect(await read()).toBe(200);
    await db
      .update(repoTokens)
      .set({ revokedAt: new Date() })
      .where(eq(repoTokens.id, token.token.id));
    expect(await read()).toBe(401);
  });

  it("honors explicit denials during a partial outage and retries unexpected errors", async () => {
    const { read } = await person();
    identity.account.mockRejectedValue(
      new ClerkAPIResponseError("configuration", { status: 403, data: [] }),
    );
    expect(await read()).toBe(503);
    identity.account.mockRejectedValue(new TypeError("fetch failed"));
    identity.memberships.mockResolvedValue({ data: [] });
    expect(await read()).toBe(401);
  });

  it("does not transfer tokens to a new Clerk identity with the same verified email", async () => {
    const { read, claims } = await person();
    expect(await userForSession({ ...claims, clerkUserId: "user_new" })).toBeNull();
    expect(await read()).toBe(200);
  });

  it("uses agent keys only for the API, CLI and MCP, including the main key", async () => {
    const { world, claims, token } = await person();
    const rpc = async (key: string): Promise<number> =>
      (
        await request("/mcp", {
          method: "POST",
          bearer: key,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
        })
      ).status;
    for (const key of [
      sessionToken({ sub: claims.clerkUserId, email: claims.email }),
      token.secret,
    ]) {
      expect((await api({ key }, "GET", "/v1/me")).status).toBe(401);
      expect((await cli({ key }, "login", "--main")).ok).toBe(false);
      expect((await cli({ key }, "whoami")).ok).toBe(false);
      expect(await rpc(key)).toBe(401);
    }
    const agent = world.boss;
    expect((await api(agent, "GET", "/v1/me")).data).toMatchObject({ agent: { id: agent.id } });
    expect((await cli(agent, "login", "--main")).ok).toBe(true);
    expect((await cli(agent, "whoami")).ok).toBe(true);
    expect(await rpc(agent.key)).toBe(200);
    await db.update(apiKeys).set({ revokedAt: new Date() }).where(eq(apiKeys.agentId, agent.id));
    expect((await api(agent, "GET", "/v1/me")).status).toBe(401);
    expect((await cli(agent, "whoami")).ok).toBe(false);
    expect(await rpc(agent.key)).toBe(401);
  });
});
