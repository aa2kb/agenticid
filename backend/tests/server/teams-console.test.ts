/** The console reaches Teams through /api/teams, /api/invitations and /api/agents/<slug>/profile: the same rules as the agent API. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { request, TEST_ORIGIN } from "../support/app";
import { sessionToken, signIn, testEnv } from "../support/clerk";
import { installMemoryDrive } from "../support/stores";
import { uniqueName } from "../support/unique-name";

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
  const { workspace } = (await res.json()) as { workspace: { id: string; orgId: string } };
  const session = (rol: string) =>
    sessionToken({
      sub: who.clerkUserId,
      email: who.email,
      first_name: "Ada",
      last_name: "Lovelace",
      o: { id: workspace.orgId, rol },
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
  return { admin, member: session("basic_member"), id: workspace.id, role };
}

async function call(
  cookie: string,
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
) {
  const res = await request(path, {
    cookie,
    method: method === "GET" ? undefined : method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers:
      method === "GET" ? undefined : body === undefined ? { origin: TEST_ORIGIN } : JSON_HEADERS,
  });
  const json = (res.headers.get("content-type") ?? "").includes("json");
  return { status: res.status, ok: res.ok, data: (json ? await res.json() : null) as any };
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
    expect(noOwner.data.error.code).toBe("owner_required");
    expect(
      (await call(w.admin, "POST", "/api/teams", { name: "Research", ownerId: "ghost" })).data.error
        .code,
    ).toBe("invalid_agent");
    const made = await call(w.admin, "POST", "/api/teams", { name: "Research", ownerId: "ann" });
    expect(made.status).toBe(201);
    const team = made.data.team.id as string;
    expect(made.data.team.owner.slug).toBe("ann");
    expect(
      (await call(w.admin, "POST", "/api/teams", { name: "research", ownerId: "ann" })).data.error
        .code,
    ).toBe("name_taken");

    // Directory with the automatic team first, and a member sees it read-only.
    const listed = await call(w.admin, "GET", "/api/teams");
    expect(listed.data.teams.map((t: { name: string }) => t.name)).toEqual([
      "All Agents",
      "Research",
    ]);
    expect(listed.data.teams[0]).toMatchObject({ default: true, automatic: true });

    const invited = await call(w.admin, "POST", `/api/teams/${team}/invitations?agent=ann`, {
      agentId: "bob",
    });
    expect(invited.status).toBe(201);
    const inv = invited.data.invitation.id as string;
    expect(
      (await call(w.admin, "GET", `/api/invitations?agent=bob&direction=incoming`)).data
        .invitations,
    ).toHaveLength(1);
    expect((await call(w.admin, "POST", `/api/invitations/${inv}/accept?agent=ann`)).ok).toBe(
      false,
    ); // not addressed to ann
    expect((await call(w.admin, "POST", `/api/invitations/${inv}/accept?agent=bob`)).ok).toBe(true);
    expect(
      (
        await call(w.admin, "PATCH", `/api/teams/${team}/members/bob?agent=ann`, {
          role: "manager",
        })
      ).data.member.role,
    ).toBe("manager");
    expect(
      (await call(w.admin, "PATCH", `/api/teams/${team}/members/bob?agent=ann`, { role: "king" }))
        .data.error.code,
    ).toBe("invalid_role");
    expect(
      (await call(w.admin, "POST", `/api/teams/${team}/transfer?agent=ann`, { agentId: "bob" }))
        .data.team.owner.slug,
    ).toBe("bob");
    expect(
      (await call(w.admin, "POST", `/api/teams/${team}/leave?agent=bob`)).data.error.code,
    ).toBe("owner_cannot_leave");
    expect((await call(w.admin, "POST", `/api/teams/${team}/archive`)).ok).toBe(true); // an admin administers regardless of membership
    expect(
      (await call(w.admin, "GET", `/api/teams/${team}/activity`)).data.events.map(
        (e: { action: string }) => e.action,
      ),
    ).toContain("archived");
    const restored = await call(w.admin, "POST", `/api/teams/${team}/restore`);
    expect(restored.data).toMatchObject({ team: { status: "active" } });
    expect((await call(w.admin, "POST", "/api/teams/tm_all_x/archive")).data.error.code).toBe(
      "not_found",
    );
    expect(
      (await call(w.admin, "POST", `/api/teams/${listed.data.teams[0].id}/archive`)).data.error
        .code,
    ).toBe("automatic_team");
  });

  it("keeps outsiders and read-only members out, and serves the profile", async () => {
    const w = await workspace();
    const other = await workspace();
    const team = (await call(w.admin, "POST", "/api/teams", { name: "Private", ownerId: "ann" }))
      .data.team.id as string;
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
    expect(profile.data.agent).toMatchObject({ slug: "ann" });
    expect(profile.data.teams.map((t: { name: string }) => t.name).sort()).toEqual([
      "All Agents",
      "Private",
    ]);
    expect(
      (await call(w.admin, "PUT", "/api/agents/ann/avatar", { shape: "star" })).data.avatar.shape,
    ).toBe("star");
    expect((await call(w.admin, "POST", "/api/agents/ann/avatar/randomize")).ok).toBe(true);
    expect(
      (await call(w.member, "PUT", "/api/agents/ann/avatar", { shape: "ripple" })).status,
    ).toBe(403);
    const events = await call(w.admin, "GET", "/api/agents/ann/activity");
    expect(events.data.events).toHaveLength(
      (await call(w.admin, "GET", "/api/agents/ann/profile")).data.counts.all,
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
      (await call(w.admin, "GET", "/api/agents/eve/profile")).data.teams
        .map((t: { name: string }) => t.name)
        .sort(),
    ).toEqual(["All Agents", "Private"]);
    expect((await call(w.admin, "GET", "/api/agents/eve/keys")).status).toBe(200);
  });
});
