/** The console reaches Teams through /api/teams, /api/invitations and /api/agents/<slug>/profile: the same rules as the agent API. */
import "./console-setup";
import { expect, it } from "vitest";

import { sessionToken } from "../../../support/clerk";
import { consoleCall } from "./console-call";
import { consoleWorkspace } from "./console-workspace";
import { read } from "./response";

const refused = async (...call: Parameters<typeof consoleCall>): Promise<string> => {
  const reply = await consoleCall(...call);
  return `${reply.status} ${read.error(reply).code}`;
};

it("needs an active agent as the owner of a new team", async () => {
  const { admin } = await consoleWorkspace();
  const create = { name: "Research" };
  expect(await refused(admin, ["POST /api/teams", create])).toBe("400 owner_required");
  expect(await refused(admin, ["POST /api/teams", { ...create, ownerId: "ghost" }])).toBe(
    "422 invalid_agent",
  );
  const made = await consoleCall(admin, ["POST /api/teams", { ...create, ownerId: "ann" }]);
  expect(made.status).toBe(201);
  expect(read.team(made).owner.slug).toBe("ann");
  expect(await refused(admin, ["POST /api/teams", { name: "research", ownerId: "ann" }])).toBe(
    "409 name_taken",
  );
  // The directory has the automatic team first.
  const listed = read.teams(await consoleCall(admin, ["GET /api/teams"]));
  expect(listed.map(({ name }) => name)).toEqual(["All Agents", "Research"]);
  expect(listed[0]).toMatchObject({ default: true, automatic: true });
  expect(await refused(admin, [`POST /api/teams/${listed[0]?.id}/archive`])).toBe(
    "409 automatic_team",
  );
  expect(await refused(admin, ["POST /api/teams/tm_all_x/archive"])).toBe("404 not_found");
});

it("lets an admin answer for an agent, with the same failures as the API", async () => {
  const { admin } = await consoleWorkspace();
  const team = read.team(
    await consoleCall(admin, ["POST /api/teams", { name: "Research", ownerId: "ann" }]),
  ).id;
  const path = `/api/teams/${team}`;
  const invited = await consoleCall(admin, [
    `POST ${path}/invitations?agent=ann`,
    { agentId: "bob" },
  ]);
  expect(invited.status).toBe(201);
  const invitation = `/api/invitations/${read.invitation(invited).id}`;
  const incoming = await consoleCall(admin, ["GET /api/invitations?agent=bob&direction=incoming"]);
  expect(read.invitations(incoming)).toHaveLength(1);
  // It is not addressed to Ann.
  expect((await consoleCall(admin, [`POST ${invitation}/accept?agent=ann`])).ok).toBe(false);
  expect((await consoleCall(admin, [`POST ${invitation}/accept?agent=bob`])).ok).toBe(true);
  const bob = `PATCH ${path}/members/bob?agent=ann`;
  const promoted = await consoleCall(admin, [bob, { role: "manager" }]);
  expect(read.member(promoted).role).toBe("manager");
  expect(await refused(admin, [bob, { role: "king" }])).toBe("400 invalid_role");
  const moved = await consoleCall(admin, [`POST ${path}/transfer?agent=ann`, { agentId: "bob" }]);
  expect(read.team(moved).owner.slug).toBe("bob");
  expect(await refused(admin, [`POST ${path}/leave?agent=bob`])).toBe("409 owner_cannot_leave");
  expect(await refused(admin, [`POST ${path}/leave`])).toBe("403 forbidden");
  // An admin administers regardless of membership.
  expect((await consoleCall(admin, [`POST ${path}/archive`])).ok).toBe(true);
  const events = read.events(await consoleCall(admin, [`GET ${path}/activity`]));
  expect(events.map(({ action }) => action)).toContain("archived");
  const restored = await consoleCall(admin, [`POST ${path}/restore`]);
  expect(restored.data).toMatchObject({ team: { status: "active" } });
});

it("keeps other workspaces and signed-out visitors out", async () => {
  const { admin } = await consoleWorkspace();
  const other = await consoleWorkspace();
  const team = read.team(
    await consoleCall(admin, ["POST /api/teams", { name: "Private", ownerId: "ann" }]),
  ).id;
  // Another workspace's admin sees nothing of this one, not even that it exists.
  expect(await refused(other.admin, [`GET /api/teams/${team}`])).toBe("404 not_found");
  await consoleCall(admin, ["POST /api/agents", { firstName: "Zed", slug: "zed" }]);
  expect(await refused(other.admin, ["GET /api/agents/zed/profile"])).toBe("404 not_found");
  expect((await consoleCall(admin, ["GET /api/teams"])).status).toBe(200);
  expect((await consoleCall("", ["GET /api/teams"])).status).toBe(401);
  const stranger = sessionToken({
    sub: "user_test_stranger",
    email: "stranger@example.com",
    o: { id: "org_unknown", rol: "admin" },
  });
  expect(await refused(stranger, ["GET /api/teams"])).toBe("403 forbidden");
});

it("lets a read-only member look, but never change anything or act as an agent", async () => {
  const { admin, member } = await consoleWorkspace();
  const create = { name: "Private", ownerId: "ann" };
  const { id } = read.team(await consoleCall(admin, ["POST /api/teams", create]));
  for (const path of ["/api/teams", `/api/teams/${id}`, `/api/teams/${id}/activity`]) {
    expect((await consoleCall(member, [`GET ${path}`])).status).toBe(200);
  }
  expect((await consoleCall(member, [`GET /api/invitations?teamId=${id}`])).status).toBe(200);
  const changes = [
    ["POST /api/teams", { name: "Nope", ownerId: "ann" }],
    [`PATCH /api/teams/${id}`, { name: "Nope" }],
    [`POST /api/teams/${id}/invitations`, { agentId: "bob" }],
    [`POST /api/teams/${id}/transfer`, { agentId: "bob" }],
    [`POST /api/teams/${id}/archive`],
    [`DELETE /api/teams/${id}/members/ann`],
    ["PUT /api/agents/ann/avatar", { shape: "ripple" }],
    [`PATCH /api/teams/${id}?agent=ann`, { name: "Nope" }],
  ] as const;
  for (const change of changes) expect(await refused(member, change)).toBe("403 forbidden");
  expect(await refused(member, ["GET /api/teams?agent=ann"])).toBe("403 forbidden");
  const unchanged = await consoleCall(admin, [`GET /api/teams/${id}`]);
  expect(unchanged.data).toMatchObject({ team: { name: "Private", status: "active" } });
});

it("acts only as an active agent of the workspace", async () => {
  const { admin } = await consoleWorkspace();
  expect(await refused(admin, ["GET /api/teams?agent=ghost"])).toBe("404 not_found");
  expect((await consoleCall(admin, ["GET /api/teams?agent=ann"])).status).toBe(200);
});

it("serves the profile and the avatar, and adds a new agent to its teams", async () => {
  const { admin } = await consoleWorkspace();
  const create = { name: "Private", ownerId: "ann" };
  const team = read.team(await consoleCall(admin, ["POST /api/teams", create])).id;
  const teamsOf = async (slug: string): Promise<string[]> => {
    const profile = await consoleCall(admin, [`GET /api/agents/${slug}/profile`]);
    const names = read.memberships(profile).map(({ name }) => name);
    return names.toSorted();
  };
  const ann = await consoleCall(admin, ["GET /api/agents/ann/profile"]);
  expect(read.agent(ann)).toMatchObject({ slug: "ann" });
  expect(await teamsOf("ann")).toEqual(["All Agents", "Private"]);
  const avatar = await consoleCall(admin, ["PUT /api/agents/ann/avatar", { shape: "star" }]);
  expect(read.avatar(avatar).shape).toBe("star");
  expect((await consoleCall(admin, ["POST /api/agents/ann/avatar/randomize"])).ok).toBe(true);
  const events = read.events(await consoleCall(admin, ["GET /api/agents/ann/activity"]));
  const after = await consoleCall(admin, ["GET /api/agents/ann/profile"]);
  expect(events).toHaveLength(read.counts(after).all);
  // Creating an agent from the console takes teams and an avatar in one step, and the keys route still works.
  const eve = await consoleCall(admin, [
    "POST /api/agents",
    {
      firstName: "Eve",
      slug: "eve",
      teamIds: [team],
      avatar: { shape: "soft", eyes: "oval", color: "rose" },
    },
  ]);
  expect(eve.status).toBe(201);
  expect(await teamsOf("eve")).toEqual(["All Agents", "Private"]);
  expect((await consoleCall(admin, ["GET /api/agents/eve/keys"])).status).toBe(200);
});
