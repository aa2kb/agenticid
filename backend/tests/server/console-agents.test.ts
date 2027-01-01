/** Adding an agent from the console: admins only, in the session's own workspace, with the member on the audit log. */
import { agents, auditLog, mailboxes, users, workspaces } from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { AGENT_LIMIT } from "@/lib/agent/rules";

import { request, TEST_ORIGIN } from "../support/app";
import { sessionToken, signIn, testEnv } from "../support/clerk";
import type { TestUser } from "../support/clerk";
import { uniqueName } from "../support/unique-name";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original()),
);

const JSON_HEADERS = { origin: TEST_ORIGIN, "content-type": "application/json" };

/** A person with a workspace of their own, and the session token for a role in it. */
async function owner() {
  const id = uniqueName("");
  const who: TestUser = signIn(`owner${id}@example.com`, "Ada", "Lovelace");
  const slug = `orchard-team-${id}`;
  const res = await request("/api/workspaces", {
    cookie: who.token,
    method: "POST",
    body: JSON.stringify({ name: `Team ${id}`, slug }),
    headers: JSON_HEADERS,
  });
  const { workspace } = (await res.json()) as { workspace: { id: string; orgId: string } };
  const token = (rol?: string): string =>
    sessionToken({
      sub: who.clerkUserId,
      email: who.email,
      first_name: "Ada",
      last_name: "Lovelace",
      o: { id: workspace.orgId, ...(rol ? { rol } : {}) },
    });
  return {
    who,
    slug,
    id: workspace.id,
    admin: token("admin"),
    member: token("member"),
    noRole: token(),
  };
}

const add = (
  cookie: string | undefined,
  input: unknown,
  headers: Record<string, string> = JSON_HEADERS,
) => request("/api/agents", { cookie, method: "POST", body: JSON.stringify(input), headers });

const agentsPage = async (token: string) =>
  (await (await request("/agents", { cookie: token, document: true })).json()) as Record<
    string,
    any
  >;
const agentsOf = (workspaceId: string) =>
  db.select().from(agents).where(eq(agents.workspaceId, workspaceId));
const bot = { firstName: " Billing ", lastName: "Bot", slug: "billing-bot" };

beforeEach(() => {
  testEnv.WORKSPACE_CREATORS = "*";
});

describe("POST /api/agents", () => {
  it("lets an admin add an agent with its address, recorded under the member", async () => {
    const team = await owner();
    const res = await add(team.admin, bot);
    expect(res.status).toBe(201);
    const address = `billing-bot.${team.slug}@mail.agenticid.cloud`;
    expect(await res.json()).toEqual({
      agent: { slug: "billing-bot", name: "Billing Bot", address },
    });

    const [agent] = await agentsOf(team.id);
    expect(agent).toMatchObject({
      slug: "billing-bot",
      displayName: "Billing Bot",
      title: "",
      team: "",
      managerId: null,
      status: "active",
    });
    expect(
      await db.select().from(mailboxes).where(eq(mailboxes.workspaceId, team.id)),
    ).toMatchObject([{ agentId: agent?.id, address }]);
    const [me] = await db.select().from(users).where(eq(users.email, team.who.email));
    const log = await db.select().from(auditLog).where(eq(auditLog.workspaceId, team.id));
    expect(log.filter((e) => e.action === "agent.created")).toMatchObject([
      { actorType: "member", actorId: me?.id, targetId: agent?.id },
    ]);

    const page = await agentsPage(team.admin);
    expect(page.creation).toEqual({ allowed: true, suffix: `.${team.slug}@mail.agenticid.cloud` });
    expect(page.agents).toMatchObject([{ name: "Billing Bot", address }]);
  });

  it("refuses members and sessions without a role, and tells the screen", async () => {
    const team = await owner();
    for (const token of [team.member, team.noRole]) {
      const res = await add(token, bot);
      expect(res.status).toBe(403);
      expect(await res.json()).toMatchObject({ error: { code: "not_allowed" } });
      expect((await agentsPage(token)).creation.allowed).toBe(false);
    }
    expect(await agentsOf(team.id)).toHaveLength(0);
  });

  it("only ever adds to, and shows, the session's own workspace", async () => {
    const [mine, theirs] = [await owner(), await owner()];
    expect((await add(mine.admin, { ...bot, workspaceId: theirs.id })).status).toBe(400);
    expect((await add(mine.admin, bot)).status).toBe(201);
    expect(await agentsOf(theirs.id)).toHaveLength(0);
    expect((await agentsPage(theirs.admin)).agents).toEqual([]);
    // The same address part is free in another workspace.
    expect((await add(theirs.admin, bot)).status).toBe(201);
    expect(await agentsOf(mine.id)).toHaveLength(1);
  });

  it("refuses a session with no workspace and a suspended workspace", async () => {
    const stranger = signIn("stranger@example.com", "No", "Team");
    expect((await add(stranger.token, bot)).status).toBe(403);
    const team = await owner();
    await db.update(workspaces).set({ status: "suspended" }).where(eq(workspaces.id, team.id));
    const res = await add(team.admin, bot);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: "not_allowed" } });
    expect(await agentsOf(team.id)).toHaveLength(0);
  });

  it("needs a session, this app's Origin and a JSON body", async () => {
    const team = await owner();
    expect((await add(undefined, bot)).status).toBe(401);
    expect((await add(team.admin, bot, { "content-type": "application/json" })).status).toBe(403);
    const foreign = await add(team.admin, bot, { ...JSON_HEADERS, origin: "https://evil.example" });
    expect(await foreign.json()).toMatchObject({ error: { code: "bad_origin" } });
    expect(
      (await add(team.admin, bot, { origin: TEST_ORIGIN, "content-type": "text/plain" })).status,
    ).toBe(415);
    expect(await agentsOf(team.id)).toHaveLength(0);
  });

  it.each([
    { ...bot, firstName: "  " },
    { ...bot, firstName: "x".repeat(41) },
    { ...bot, lastName: "line\nbreak" },
    { ...bot, firstName: "x".repeat(40), lastName: "y".repeat(40) },
    { ...bot, slug: "-bot" },
    { ...bot, slug: "a.b" },
    { ...bot, slug: "x".repeat(32) },
    { ...bot, slug: "postmaster" },
    { ...bot, slug: "NoReply" },
    null,
  ])("refuses %j", async (input) => {
    const team = await owner();
    const res = await add(team.admin, input);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "invalid_input" } });
    expect(await agentsOf(team.id)).toHaveLength(0);
  });

  it.each(["support", "billing", "help", "test", "admin"])(
    "accepts %s: the workspace is part of the address",
    async (slug) => {
      const team = await owner();
      expect((await add(team.admin, { ...bot, slug })).status).toBe(201);
    },
  );

  it("says when the address is taken", async () => {
    const team = await owner();
    expect((await add(team.admin, bot)).status).toBe(201);
    const res = await add(team.admin, { firstName: "Other", slug: "Billing-Bot" });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: { code: "slug_taken", message: "That address is taken" },
    });
  });

  it(`stops at ${AGENT_LIMIT} agents`, async () => {
    const team = await owner();
    for (let i = 0; i < AGENT_LIMIT; i++) {
      await db.insert(agents).values({
        id: `ag_limit_${i}`,
        workspaceId: team.id,
        slug: `a${i}`,
        displayName: `A ${i}`,
        createdAt: new Date(),
      });
    }
    const res = await add(team.admin, bot);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({
      error: { code: "agent_limit", message: "A team can have at most 50 agents" },
    });
    expect(await agentsOf(team.id)).toHaveLength(AGENT_LIMIT);
  });
});
