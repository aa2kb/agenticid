/** The console reaches Teams through /api/teams, /api/invitations and /api/agents/<slug>/profile: the same rules as the agent API. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { request, TEST_ORIGIN } from "../support/app";
import { sessionToken, signIn, testEnv } from "../support/clerk";
import { installMemoryDrive } from "../support/stores";
import { uniqueName } from "../support/unique-name";
import { read } from "./teams-response";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original()),
);

const JSON_HEADERS = { origin: TEST_ORIGIN, "content-type": "application/json" };
async function workspace(role: "admin" | "basic_member" = "admin") {
  const id = uniqueName("");
  const who = signIn(`teams-owner${id}@example.com`, "Ada", "Lovelace");
  const res = await request("/api/workspaces", {
    cookie: who.token,
    method: "POST",
    body: JSON.stringify({ name: `Teams ${id}`, slug: `orchard-teams-${id}` }),
    headers: JSON_HEADERS,
  });
  const created = read.workspace({ data: await res.json() });
  const session = (rol: string): string =>
    sessionToken({
      sub: who.clerkUserId,
      email: who.email,
      first_name: "Ada",
      last_name: "Lovelace",
      o: { id: created.orgId, rol },
    });
  const admin = session("admin");
  for (const agent of ["ann", "bob"]) {
    expect(
      (
        await request("/api/agents", {
          cookie: admin,
          method: "POST",
          body: JSON.stringify({ firstName: agent, slug: agent }),
          headers: JSON_HEADERS,
        })
      ).status,
    ).toBe(201);
  }
  return { admin, member: session("basic_member"), id: created.id, role };
}

async function call(
  cookie: string,
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
): Promise<{ status: number; ok: boolean; data: unknown }> {
  const res = await request(path, {
    cookie,
    method: method === "GET" ? undefined : method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers:
      method === "GET" ? undefined : body === undefined ? { origin: TEST_ORIGIN } : JSON_HEADERS,
  });
  const json = (res.headers.get("content-type") ?? "").includes("json");
  const data: unknown = json ? await res.json() : null;
  return { status: res.status, ok: res.ok, data };
}

beforeEach(() => {
  testEnv.WORKSPACE_CREATORS = "*";
  installMemoryDrive();
});

describe("the console's team routes", () => {
  it("runs the whole lifecycle as an admin acting for agents, with the same failures as the API", async () => {
    const w = await workspace();
    // A signed-in person owns nothing: an owner is required, and a stranger cannot be the owner.
    const noOwner = await call(w.admin, "POST", "/api/teams", { name: "Research" });
    expect(read.error(noOwner).code).toBe("owner_required");
    expect(
      read.error(await call(w.admin, "POST", "/api/teams", { name: "Research", ownerId: "ghost" }))
        .code,
    ).toBe("invalid_agent");
    const made = await call(w.admin, "POST", "/api/teams", { name: "Research", ownerId: "ann" });
    expect(made.status).toBe(201);
    const team = read.team(made).id;
    expect(read.team(made).owner.slug).toBe("ann");
    expect(
      read.error(await call(w.admin, "POST", "/api/teams", { name: "research", ownerId: "ann" }))
        .code,
    ).toBe("name_taken");

    // Directory with the automatic team first, and a member sees it read-only.
    const listed = await call(w.admin, "GET", "/api/teams");
    expect(read.teams(listed).map((t) => t.name)).toEqual(["All Agents", "Research"]);
    expect(read.teams(listed)[0]).toMatchObject({ default: true, automatic: true });

    const invited = await call(w.admin, "POST", `/api/teams/${team}/invitations?agent=ann`, {
      agentId: "bob",
    });
    expect(invited.status).toBe(201);
    const inv = read.invitation(invited).id;
    expect(
      read.invitations(await call(w.admin, "GET", `/api/invitations?agent=bob&direction=incoming`)),
    ).toHaveLength(1);
    expect((await call(w.admin, "POST", `/api/invitations/${inv}/accept?agent=ann`)).ok).toBe(
      false,
    ); // not addressed to ann
    expect((await call(w.admin, "POST", `/api/invitations/${inv}/accept?agent=bob`)).ok).toBe(true);
    expect(
      read.member(
        await call(w.admin, "PATCH", `/api/teams/${team}/members/bob?agent=ann`, {
          role: "manager",
        }),
      ).role,
    ).toBe("manager");
    expect(
      read.error(
        await call(w.admin, "PATCH", `/api/teams/${team}/members/bob?agent=ann`, { role: "king" }),
      ).code,
    ).toBe("invalid_role");
    expect(
      read.team(
        await call(w.admin, "POST", `/api/teams/${team}/transfer?agent=ann`, { agentId: "bob" }),
      ).owner.slug,
    ).toBe("bob");
    expect(read.error(await call(w.admin, "POST", `/api/teams/${team}/leave?agent=bob`)).code).toBe(
      "owner_cannot_leave",
    );
    expect((await call(w.admin, "POST", `/api/teams/${team}/archive`)).ok).toBe(true); // an admin administers regardless of membership
    expect(
      read.events(await call(w.admin, "GET", `/api/teams/${team}/activity`)).map((e) => e.action),
    ).toContain("archived");
    const restored = await call(w.admin, "POST", `/api/teams/${team}/restore`);
    expect(restored.data).toMatchObject({ team: { status: "active" } });
    expect(read.error(await call(w.admin, "POST", "/api/teams/tm_all_x/archive")).code).toBe(
      "not_found",
    );
    expect(
      read.error(await call(w.admin, "POST", `/api/teams/${read.teams(listed)[0]?.id}/archive`))
        .code,
    ).toBe("automatic_team");
  });

  it("keeps outsiders and read-only members out, and serves the profile", async () => {
    const w = await workspace();
    const other = await workspace();
    const team = read.team(
      await call(w.admin, "POST", "/api/teams", { name: "Private", ownerId: "ann" }),
    ).id;
    // Another workspace's admin sees nothing of this one, not even that it exists.
    expect((await call(other.admin, "GET", `/api/teams/${team}`)).status).toBe(404);
    await call(w.admin, "POST", "/api/agents", { firstName: "Zed", slug: "zed" });
    expect((await call(other.admin, "GET", "/api/agents/zed/profile")).status).toBe(404);
    expect((await call(w.admin, "GET", "/api/teams")).status).toBe(200);
    expect((await call("", "GET", "/api/teams")).status).toBe(401);
    // A read-only member may look, never change.
    expect((await call(w.member, "GET", "/api/teams")).status).toBe(200);
    expect(
      (await call(w.member, "POST", "/api/teams", { name: "Nope", ownerId: "ann" })).status,
    ).toBe(403);

    const profile = await call(w.admin, "GET", "/api/agents/ann/profile");
    expect(read.agent(profile)).toMatchObject({ slug: "ann" });
    expect(
      read
        .memberships(profile)
        .map((t) => t.name)
        .toSorted(),
    ).toEqual(["All Agents", "Private"]);
    expect(
      read.avatar(await call(w.admin, "PUT", "/api/agents/ann/avatar", { shape: "star" })).shape,
    ).toBe("star");
    expect((await call(w.admin, "POST", "/api/agents/ann/avatar/randomize")).ok).toBe(true);
    expect(
      (await call(w.member, "PUT", "/api/agents/ann/avatar", { shape: "ripple" })).status,
    ).toBe(403);
    const events = await call(w.admin, "GET", "/api/agents/ann/activity");
    expect(read.events(events)).toHaveLength(
      read.counts(await call(w.admin, "GET", "/api/agents/ann/profile")).all,
    );
    // Creating an agent from the console takes teams and an avatar in one step, and the keys route still works.
    const eve = await call(w.admin, "POST", "/api/agents", {
      firstName: "Eve",
      slug: "eve",
      teamIds: [team],
      avatar: { shape: "soft", eyes: "oval", color: "rose" },
    });
    expect(eve.status).toBe(201);
    expect(
      read
        .memberships(await call(w.admin, "GET", "/api/agents/eve/profile"))
        .map((t) => t.name)
        .toSorted(),
    ).toEqual(["All Agents", "Private"]);
    expect((await call(w.admin, "GET", "/api/agents/eve/keys")).status).toBe(200);
  });
});
