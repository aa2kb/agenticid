import "./setup";
import { apiKeys } from "@schema";
import { describe, expect, it } from "vitest";
import { db, eq } from "void/db";

import { userForSession } from "@/server/users";

import { request } from "../../../support/app";
import { sessionToken } from "../../../support/clerk";
import { api, cli } from "../../../support/teams-world";
import { repoOwner } from "./repo-owner";

describe("credential outages and identity checks", () => {
  it("does not transfer tokens to a new Clerk identity with the same verified email", async () => {
    const { clone, claims } = await repoOwner();
    expect(await userForSession({ ...claims, clerkUserId: "user_new" })).toBeNull();
    expect(await clone()).toBe(200);
  });

  it("uses agent keys only for the API, CLI and MCP, including the main key", async () => {
    const { world, claims, token } = await repoOwner();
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
