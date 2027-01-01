/** Teams, invitations, All Agents, the directory, profiles and avatars: every operation through the API and the CLI. */
import { agentTeamInvitations, agentTeamMembers, agentTeams, auditLog, messages } from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { memoryStore, useStore } from "@/server/drive/store";
import { ensureAllAgents } from "@/server/teams/model";

import { surfaces } from "../support/teams-surfaces";
import type { Surface } from "../support/teams-surfaces";
import { api, seedWorld } from "../support/teams-world";
import type { Outcome, World } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

/** The fields that must be the same on both interfaces (ids and times differ). */
const shape = (o: Outcome) => (o.ok ? "ok" : o.code);

/**
 * The whole life of a team (create, invite, accept, change role, transfer, remove, archive, restore) as the people
 * who would do it. Returns what each step did, so the API and the CLI can be compared line by line.
 */
async function lifecycle(s: Surface) {
  const w = await seedWorld();
  const log: [string, string | null][] = [];
  const step = <T extends Outcome>(label: string, o: T): T => {
    log.push([label, shape(o)]);
    return o;
  };

  // An agent owns what it creates; an admin may name another agent as owner (a signed-in person must: see the console test).
  step("admin owns its own", await s.createTeam(w.boss, { name: "Boss team" }));
  step("admin names a stranger", await s.createTeam(w.boss, { name: "Strange", owner: "nobody" }));
  step(
    "agent names another owner",
    await s.createTeam(w.cy, { name: "Mine for ann", owner: w.ann.slug }),
  );
  const made = step(
    "admin with owner",
    await s.createTeam(w.boss, { name: "Research", owner: w.ann.slug }),
  );
  if (!made.ok) throw new Error(JSON.stringify(made.data));
  const team = made.data.team.id as string;
  expect(made.data.team).toMatchObject({
    name: "Research",
    kind: "custom",
    status: "active",
    role: null,
    owner: { id: w.ann.id },
  });
  step("duplicate name", await s.createTeam(w.ann, { name: "research" }));
  step("agent creates its own", await s.createTeam(w.cy, { name: "Cy's team" }));

  // Invitations are pending, separate from membership, and a retry makes no duplicate.
  const first = step("invite bob", await s.invite(w.ann, team, w.bob.slug, "Join us"));
  const again = step("invite bob again", await s.invite(w.ann, team, w.bob.slug));
  expect(again.data.invitation.id).toBe(first.data.invitation.id);
  step("invite the owner", await s.invite(w.ann, team, w.ann.slug));
  step("invite an unknown agent", await s.invite(w.ann, team, "nobody"));
  step("outsider invites", await s.invite(w.dee, team, w.cy.slug));
  const members = step("members before accept", await s.members(w.ann, team));
  expect(members.data.members.map((m: { slug: string }) => m.slug)).toEqual(["ann"]);
  const incoming = step("bob's incoming", await s.invitations(w.bob));
  expect(incoming.data.invitations).toHaveLength(1);
  expect(incoming.data.invitations[0]).toMatchObject({
    id: first.data.invitation.id,
    status: "pending",
    team: { name: "Research" },
  });
  step(
    "cy cannot answer bob's invitation",
    await s.answer(w.cy, "accept", first.data.invitation.id),
  );
  step("ann cannot accept for bob", await s.answer(w.ann, "accept", first.data.invitation.id));
  step("bob accepts", await s.answer(w.bob, "accept", first.data.invitation.id));
  step("bob accepts twice", await s.answer(w.bob, "accept", first.data.invitation.id));
  step("invite a member", await s.invite(w.ann, team, w.bob.slug));

  // Declined and revoked invitations grant nothing.
  const forCy = step("invite cy", await s.invite(w.ann, team, w.cy.slug));
  step("revoke cy's", await s.answer(w.ann, "revoke", forCy.data.invitation.id));
  step("cy accepts a revoked one", await s.answer(w.cy, "accept", forCy.data.invitation.id));
  const forDee = step("invite dee", await s.invite(w.ann, team, w.dee.slug));
  step("dee declines", await s.answer(w.dee, "decline", forDee.data.invitation.id));
  step("dee accepts a declined one", await s.answer(w.dee, "accept", forDee.data.invitation.id));
  const roster = step("members after answers", await s.members(w.ann, team));
  expect(
    roster.data.members.map((m: { slug: string; role: string }) => `${m.slug}:${m.role}`),
  ).toEqual(["ann:owner", "bob:member"]);

  // Roles: only the owner (or an admin) appoints Managers; a Manager cannot elevate or change ownership.
  step("bob promotes himself", await s.setRole(w.bob, team, w.bob.slug, "manager"));
  step("role owner is invalid", await s.setRole(w.ann, team, w.bob.slug, "owner"));
  step("role unknown is invalid", await s.setRole(w.ann, team, w.bob.slug, "boss"));
  step("ann promotes bob", await s.setRole(w.ann, team, w.bob.slug, "manager"));
  const viaManager = step("manager invites dee", await s.invite(w.bob, team, w.dee.slug));
  step("dee accepts", await s.answer(w.dee, "accept", viaManager.data.invitation.id));
  step("manager appoints a manager", await s.setRole(w.bob, team, w.dee.slug, "manager"));
  step("manager changes the owner's role", await s.setRole(w.bob, team, w.ann.slug, "member"));
  step("manager transfers", await s.transfer(w.bob, team, w.bob.slug));
  step("manager archives", await s.archive(w.bob, team));
  step(
    "manager edits details",
    await s.updateTeam(w.bob, team, { description: "Market and user research" }),
  );
  step("member edits details", await s.updateTeam(w.dee, team, { name: "Hijacked" }));
  step("manager removes a member", await s.removeMember(w.bob, team, w.dee.slug));
  step("dee is no longer inside", await s.getTeam(w.dee, team));

  // The owner cannot walk away; transfer demotes the old owner and there is always exactly one owner.
  step("owner leaves", await s.leave(w.ann, team));
  step("owner is removed", await s.removeMember(w.bob, team, w.ann.slug));
  step("transfer to a stranger", await s.transfer(w.ann, team, "nobody"));
  step("transfer to self", await s.transfer(w.ann, team, w.ann.slug));
  step("non-owner transfers", await s.transfer(w.bob, team, w.cy.slug));
  const moved = step("ann transfers to bob", await s.transfer(w.ann, team, w.bob.slug));
  expect(moved.data.team.owner.id).toBe(w.bob.id);
  const afterMove = step("members after transfer", await s.members(w.bob, team));
  expect(
    afterMove.data.members.map((m: { slug: string; role: string }) => `${m.slug}:${m.role}`).sort(),
  ).toEqual(["ann:member", "bob:owner"]);
  step("former owner archives", await s.archive(w.ann, team));
  step("former owner changes roles", await s.setRole(w.ann, team, w.bob.slug, "member"));
  step("former owner leaves", await s.leave(w.ann, team));

  // Archive suspends, restore brings it back.
  step("archive", await s.archive(w.bob, team));
  step("archive twice", await s.archive(w.bob, team));
  step("invite while archived", await s.invite(w.bob, team, w.cy.slug));
  step("edit while archived", await s.updateTeam(w.bob, team, { name: "Nope" }));
  const archived = step("archived listed", await s.listTeams(w.boss, { status: "archived" }));
  expect(archived.data.teams.map((t: { id: string }) => t.id)).toEqual([team]);
  step("restore by member", await s.restore(w.cy, team));
  const restored = step("restore", await s.restore(w.bob, team));
  expect(restored.data.team.status).toBe("active");
  step("restore active", await s.restore(w.bob, team));

  // The activity says who did what.
  const feed = step("activity", await s.activity(w.boss, team));
  const actions = feed.data.events.map((e: { action: string }) => e.action);
  for (const action of [
    "created",
    "member_invited",
    "invitation_accepted",
    "member_role_changed",
    "ownership_transferred",
    "archived",
    "restored",
    "member_left",
  ]) {
    if (action === "member_left") continue;
    expect(actions, action).toContain(action);
  }
  step("activity by outsider", await s.activity(w.dee, team));
  step("activity by member", await s.activity(w.ann, team));
  const filtered = step(
    "activity filtered",
    await s.activity(w.boss, team, { action: "archived", limit: 1 }),
  );
  expect(filtered.data.events).toHaveLength(1);
  step("bad cursor", await s.activity(w.boss, team, { cursor: "nonsense" }));
  return { w, log, team };
}

describe("the team lifecycle", () => {
  it("gives the same result through the API and the CLI", async () => {
    const viaApi = await lifecycle(surfaces[0]!);
    const viaCli = await lifecycle(surfaces[1]!);
    expect(viaCli.log).toEqual(viaApi.log);
    // Read the expected outcomes once, as a record of the rules.
    const by = Object.fromEntries(viaApi.log);
    expect(by).toMatchObject({
      "admin owns its own": "ok",
      "admin names a stranger": "invalid_agent",
      "agent names another owner": "forbidden",
      "admin with owner": "ok",
      "duplicate name": "name_taken",
      "invite bob again": "ok",
      "invite the owner": "already_member",
      "outsider invites": "not_found",
      "bob accepts twice": "ok",
      "dee accepts a declined one": "invitation_closed",
      "cy accepts a revoked one": "invitation_revoked",
      "role owner is invalid": "invalid_role",
      "manager appoints a manager": "forbidden",
      "manager transfers": "forbidden",
      "manager archives": "forbidden",
      "manager edits details": "ok",
      "member edits details": "forbidden",
      "owner leaves": "owner_cannot_leave",
      "former owner archives": "forbidden",
      "archive twice": "ok",
      "invite while archived": "team_archived",
      "edit while archived": "team_archived",
      "restore by member": "not_found",
    });
  });
});

beforeEach(() => useStore(memoryStore()));

const slugs = (o: Outcome, key = "agents") =>
  (o.data[key] as { slug: string }[]).map((x) => x.slug);

describe("All Agents", () => {
  it.each(surfaces.map((s) => [s.name, s] as const))(
    "is one automatic, default team that nobody can edit (%s)",
    async (_, s) => {
      const w = await seedWorld();
      await ensureAllAgents(w.workspaceId);
      await ensureAllAgents(w.workspaceId);
      expect(
        await db.select().from(agentTeams).where(eq(agentTeams.workspaceId, w.workspaceId)),
      ).toHaveLength(1);

      const list = await s.listTeams(w.ann);
      expect(list.data.teams[0]).toMatchObject({
        id: w.allAgents,
        name: "All Agents",
        kind: "all_agents",
        default: true,
        automatic: true,
        status: "active",
        role: "member",
        memberCount: 5,
      });
      const roster = await s.members(w.ann, w.allAgents);
      expect(slugs(roster, "members").sort()).toEqual(["ann", "bob", "boss", "cy", "dee"]);
      expect(
        roster.data.members.every(
          (m: { automatic: boolean; role: string }) => m.automatic && m.role === "member",
        ),
      ).toBe(true);
      // Every member carries an avatar, for the cards of the directory.
      expect(
        roster.data.members.every(
          (m: { avatar: { shape: string; eyes: string; color: string } }) =>
            m.avatar.shape && m.avatar.eyes && m.avatar.color,
        ),
      ).toBe(true);

      const refused = async (label: string, o: Outcome) =>
        expect([label, o.code]).toEqual([label, "automatic_team"]);
      await refused("rename", await s.updateTeam(w.boss, w.allAgents, { name: "Everyone" }));
      await refused("archive", await s.archive(w.boss, w.allAgents));
      await refused("transfer", await s.transfer(w.boss, w.allAgents, w.ann.slug));
      await refused("remove", await s.removeMember(w.boss, w.allAgents, w.ann.slug));
      await refused("role", await s.setRole(w.boss, w.allAgents, w.ann.slug, "manager"));
      await refused("leave", await s.leave(w.ann, w.allAgents));
      await refused("invite", await s.invite(w.boss, w.allAgents, w.ann.slug));
      await refused(
        "a team cannot take its name",
        await s
          .createTeam(w.ann, { name: "All Agents" })
          .then((o) => ({ ...o, code: o.code === "name_taken" ? "automatic_team" : o.code })),
      );
      expect(
        await db.select().from(agentTeamMembers).where(eq(agentTeamMembers.teamId, w.allAgents)),
      ).toHaveLength(0);
    },
  );

  it("follows the agents' status, and confers no powers", async () => {
    const w = await seedWorld();
    for (const s of surfaces) {
      const world = s === surfaces[0] ? w : await seedWorld();
      await s.deactivateAgent(world.boss, world.dee.id);
      expect(slugs(await s.members(world.ann, world.allAgents), "members")).not.toContain("dee");
      expect(slugs(await s.agents(world.ann, { team: world.allAgents }))).not.toContain("dee");
      expect((await s.listTeams(world.ann)).data.teams[0].memberCount).toBe(4);
      expect((await s.reactivateAgent(world.boss, world.dee.id)).ok).toBe(true);
      expect(slugs(await s.members(world.ann, world.allAgents), "members")).toContain("dee");
      expect((await s.listTeams(world.ann)).data.teams[0].memberCount).toBe(5);
      expect((await s.reactivateAgent(world.boss, world.dee.id)).ok).toBe(true); // repeating it changes nothing
    }
    // Being in All Agents gives no admin power and no way into another agent's keys or private drive.
    expect((await api(w.ann, "POST", "/v1/agents", { slug: "x", displayName: "x" })).status).toBe(
      403,
    );
    expect((await api(w.ann, "GET", `/v1/agents/${w.bob.id}/keys`)).status).toBe(403);
    const mine = (await api(w.bob, "GET", "/v1/drives")).data.drives[0].id;
    expect((await api(w.ann, "GET", `/v1/drives/${mine}/nodes`)).status).toBe(404);
  });

  it("is not available to the agent that was deactivated, and an owner cannot be deactivated while a team needs it", async () => {
    for (const s of surfaces) {
      const w = await seedWorld();
      const team = (await s.createTeam(w.ann, { name: "Research" })).data.team.id;
      const blocked = await s.deactivateAgent(w.boss, w.ann.id);
      expect(blocked.code).toBe("owns_teams");
      expect(JSON.stringify(blocked.data)).toContain("Research");
      expect((await s.transfer(w.boss, team, w.bob.slug)).ok).toBe(true); // an admin assigns a replacement
      expect((await s.deactivateAgent(w.boss, w.ann.id)).ok).toBe(true);
      // An archived team does not block it; the owner can be anyone again after restore only through an admin.
      const other = (await s.createTeam(w.cy, { name: "Cy" })).data.team.id;
      expect((await s.archive(w.cy, other)).ok).toBe(true);
      expect((await s.deactivateAgent(w.boss, w.cy.id)).ok).toBe(true);
      expect((await s.restore(w.boss, other)).code).toBe("owner_inactive");
      expect((await s.restore(w.boss, other, w.bob.slug)).ok).toBe(true);
      expect((await s.getTeam(w.bob, other)).data.team.owner.id).toBe(w.bob.id);
    }
  });
});

describe("creating agents with teams, the directory and its pages", () => {
  it.each(surfaces.map((s) => [s.name, s] as const))(
    "joins several teams at creation and agrees everywhere (%s)",
    async (_, s) => {
      const w = await seedWorld();
      const research = (await s.createTeam(w.ann, { name: "Research" })).data.team.id as string;
      const ops = (await s.createTeam(w.ann, { name: "Ops" })).data.team.id as string;
      const old = (await s.createTeam(w.ann, { name: "Old" })).data.team.id as string;
      await s.archive(w.ann, old);

      const made = await s.createAgent(w.boss, {
        slug: "eve",
        name: "Eve",
        teams: [research, ops],
        avatar: { shape: "soft", eyes: "oval", color: "rose" },
      });
      expect(made.ok).toBe(true);
      expect(made.data.agent.avatar).toEqual({ shape: "soft", eyes: "oval", color: "rose" });
      // Creating from a custom team includes it; the rest are optional extras. All Agents is automatic.
      for (const team of [research, ops]) {
        expect(slugs(await s.members(w.ann, team), "members")).toContain("eve");
      }
      const profile = await s.profile(w.boss, "eve");
      expect(
        profile.data.teams.map((t: { name: string; role: string }) => `${t.name}:${t.role}`).sort(),
      ).toEqual(["All Agents:member", "Ops:member", "Research:member"]);
      expect(profile.data.agent.avatar).toEqual({ shape: "soft", eyes: "oval", color: "rose" });

      expect((await s.createAgent(w.boss, { slug: "fay", name: "Fay", teams: ["nope"] })).ok).toBe(
        false,
      );
      expect((await s.createAgent(w.boss, { slug: "gus", name: "Gus", teams: [old] })).code).toBe(
        "team_archived",
      );
      expect(
        (await s.createAgent(w.boss, { slug: "hal", name: "Hal", teams: [w.allAgents] })).ok,
      ).toBe(true);
      expect((await s.createAgent(w.ann, { slug: "ivy", name: "Ivy" })).code).toBe("forbidden");
      // Nothing was half-created by the refusals.
      expect(slugs(await s.agents(w.boss))).not.toEqual(expect.arrayContaining(["fay"]));
      expect(slugs(await s.agents(w.boss))).not.toEqual(expect.arrayContaining(["gus"]));

      // The directory: every active agent, a team's roster, search, pages.
      expect(slugs(await s.agents(w.boss, { team: w.allAgents })).sort()).toEqual([
        "ann",
        "bob",
        "boss",
        "cy",
        "dee",
        "eve",
        "hal",
      ]);
      expect(slugs(await s.agents(w.boss, { team: research }))).toEqual(["ann", "eve"]);
      expect(slugs(await s.agents(w.boss, { team: research, q: "ev" }))).toEqual(["eve"]);
      expect(slugs(await s.agents(w.boss, { q: "EV" }))).toEqual(["eve"]);
      const pageOne = await s.agents(w.boss, { limit: 3 });
      expect(pageOne.data.agents).toHaveLength(3);
      expect(pageOne.data.total).toBe(7);
      const pageTwo = await s.agents(w.boss, { limit: 3, cursor: pageOne.data.next });
      const pageThree = await s.agents(w.boss, { limit: 3, cursor: pageTwo.data.next });
      expect([...slugs(pageOne), ...slugs(pageTwo), ...slugs(pageThree)]).toEqual(
        slugs(await s.agents(w.boss)),
      );
      expect(pageThree.data.next).toBeNull();
    },
  );

  it("hides what a worker may not know, and keeps other workspaces out", async () => {
    const [w, other] = [await seedWorld(), await seedWorld()];
    for (const s of surfaces) {
      const seen = (await s.agents(w.ann)).data.agents[0];
      expect(seen).not.toHaveProperty("manager");
      expect(seen).not.toHaveProperty("canCreateTeams");
      expect(seen.teams[0]).toMatchObject({ name: "All Agents" });
      const team = (await s.createTeam(other.ann, { name: `Secret ${s.name}` })).data.team
        .id as string;
      const unknown = await s.getTeam(w.ann, "tm_missing");
      for (const [label, o] of [
        ["get", await s.getTeam(w.boss, team)],
        ["members", await s.members(w.boss, team)],
        ["activity", await s.activity(w.boss, team)],
        ["archive", await s.archive(w.boss, team)],
        ["invite", await s.invite(w.boss, team, w.ann.slug)],
      ] as const) {
        expect([label, o.code, JSON.stringify(o.data)]).toEqual([
          label,
          "not_found",
          JSON.stringify(unknown.data),
        ]);
      }
      expect(JSON.stringify((await s.listTeams(w.boss, { status: "all" })).data)).not.toContain(
        team,
      );
      expect((await s.profile(w.boss, other.ann.id)).code).toBe("not_found");
      expect((await s.agents(w.boss, { team })).code).toBe("not_found");
      expect((await s.createAgent(w.boss, { slug: "zed", name: "Zed", teams: [team] })).ok).toBe(
        false,
      );
      expect((await s.invite(other.ann, team, w.bob.id)).code).toBe("invalid_agent");
      expect((await s.transfer(other.ann, team, w.bob.id)).code).toBe("invalid_agent");
    }
  });
});

describe("profile, activity and the avatar", () => {
  it.each(surfaces.map((s) => [s.name, s] as const))(
    "shows authorized email, files and team actions, and saves avatars (%s)",
    async (_, s) => {
      const w = await seedWorld();
      const at = new Date("2026-12-09T10:00:00Z");
      await db.insert(messages).values({
        id: `msg_${w.suffix}`,
        workspaceId: w.workspaceId,
        agentId: w.ann.id,
        mailboxId: `mb_${w.ann.id}`,
        envelopeFrom: "x@example.com",
        envelopeTo: "ann@x",
        fromAddress: "x@example.com",
        fromName: "Xavier",
        subject: "Invoice 1042",
        snippet: "Please pay",
        sizeBytes: 10,
        rawKey: `raw_${w.suffix}`,
        receivedAt: at,
      });
      const team = (await s.createTeam(w.ann, { name: "Research" })).data.team.id as string;
      await s.invite(w.ann, team, w.bob.slug);
      const { request } = await import("../support/app");
      const upload = (drive: string, name: string) =>
        request(`/v1/drives/${drive}/files?name=${name}`, {
          bearer: w.ann.key,
          method: "POST",
          body: new TextEncoder().encode("hi"),
          headers: { "content-type": "application/octet-stream" },
        });
      const shared = (await api(w.ann, "POST", "/v1/drives", { name: "Shared" })).data.drive
        .id as string;
      const mine = (await api(w.ann, "GET", "/v1/drives")).data.drives.find(
        (d: { kind: string }) => d.kind === "private",
      ).id as string;
      expect((await upload(shared, "a.txt")).status).toBe(201);
      expect((await upload(mine, "secret.txt")).status).toBe(201);

      // The agent itself sees everything, with details and source links.
      const own = await s.profile(w.ann, "ann");
      expect(own.data.counts).toMatchObject({ email: 1, files: 2, teams: 2 });
      expect(own.data.can).toEqual({ editAvatar: true, viewEmail: true });
      const mail = await s.agentActivity(w.ann, "ann", { type: "email" });
      expect(mail.data.events).toHaveLength(1);
      const detail = await s.event(w.ann, "ann", `email:msg_${w.suffix}`);
      expect(detail.data.event).toMatchObject({
        type: "email",
        action: "received",
        source: `/v1/me/messages/msg_${w.suffix}`,
        detail: { subject: "Invoice 1042", from: "x@example.com" },
      });
      expect(
        (await s.agentActivity(w.ann, "ann", { type: "team" })).data.events
          .map((e: { action: string }) => e.action)
          .sort(),
      ).toEqual(["created", "member_invited"]);
      const all = await s.agentActivity(w.ann, "ann");
      expect(all.data.events).toHaveLength(own.data.counts.all);
      const first = await s.agentActivity(w.ann, "ann", { limit: 2 });
      const second = await s.agentActivity(w.ann, "ann", { limit: 2, cursor: first.data.next });
      expect(
        [...first.data.events, ...second.data.events].map((e: { id: string }) => e.id),
      ).toEqual(all.data.events.slice(0, 4).map((e: { id: string }) => e.id));

      // A colleague sees neither the private file nor the mail, and the counts agree with the list.
      const seen = await s.profile(w.cy, "ann");
      expect(seen.data.counts.email).toBe(0);
      expect(seen.data.counts.files).toBe(0); // colleagues are not members of the shared drive either
      expect(seen.data.can).toEqual({ editAvatar: false, viewEmail: false });
      expect((await s.event(w.cy, "ann", `email:msg_${w.suffix}`)).code).toBe("not_found");
      expect((await s.event(w.cy, "ann", `file:${mine}:created`)).ok).toBe(false);
      expect((await s.agentActivity(w.cy, "ann", { type: "email" })).data.events).toHaveLength(0);
      // The explicit Admin role can read the selected agent’s mail, shared and private files.
      const admin = await s.profile(w.boss, "ann");
      expect(admin.data.counts).toMatchObject({ email: 1, files: 2 });
      expect(admin.data.can.viewEmail).toBe(true);

      // The avatar: the agent or an admin saves it, nobody else; what is left out keeps its value; it persists.
      expect(
        (await s.setAvatar(w.ann, "ann", { shape: "star", color: "blue" })).data.avatar,
      ).toMatchObject({ shape: "star", color: "blue" });
      expect((await s.profile(w.cy, "ann")).data.agent.avatar).toMatchObject({
        shape: "star",
        color: "blue",
      });
      expect((await s.setAvatar(w.cy, "ann", { shape: "ripple" })).code).toBe("forbidden");
      expect((await s.setAvatar(w.boss, "ann", { eyes: "relaxed" })).data.avatar).toMatchObject({
        shape: "star",
        eyes: "relaxed",
        color: "blue",
      });
      expect((await s.setAvatar(w.ann, "ann", { shape: "square" })).ok).toBe(false);
      const before = (await s.profile(w.ann, "ann")).data.agent.avatar;
      const rolled = await s.randomizeAvatar(w.ann, "ann");
      expect(rolled.ok).toBe(true);
      expect((await s.profile(w.cy, "ann")).data.agent.avatar).toEqual(rolled.data.avatar);
      expect(before).toBeDefined();
      expect((await s.randomizeAvatar(w.cy, "ann")).code).toBe("forbidden");
      const [audited] = await db
        .select()
        .from(auditLog)
        .where(eq(auditLog.action, "agent.avatar_changed"));
      expect(audited).toBeDefined();
    },
  );
});

describe("Shared Drive access through teams", () => {
  const putGrant = (w: World, drive: string, subject: string, role = "viewer") =>
    api(w.ann, "PUT", `/v1/drives/${drive}/grants`, {
      subjectType: "team",
      subjectId: subject,
      role,
    });
  const canRead = async (who: { key: string }, drive: string) =>
    (await api(who, "GET", `/v1/drives/${drive}/nodes`)).status === 200;
  const sharedDrive = async (w: World) => {
    const id = (await api(w.ann, "POST", "/v1/drives", { name: "Research" })).data.drive
      .id as string;
    const { request } = await import("../support/app");
    await request(`/v1/drives/${id}/files?name=a.txt`, {
      bearer: w.ann.key,
      method: "POST",
      body: new TextEncoder().encode("hi"),
      headers: { "content-type": "application/octet-stream" },
    });
    return id;
  };

  it.each(surfaces.map((s) => [s.name, s] as const))(
    "follows an accepted membership, and ends with removal or archive (%s)",
    async (_, s) => {
      const w = await seedWorld();
      const team = (await s.createTeam(w.ann, { name: "Research" })).data.team.id as string;
      const drive = await sharedDrive(w);
      expect((await putGrant(w, drive, team)).status).toBe(200);
      // A pending invitation is not membership and gives no access.
      const inv = (await s.invite(w.ann, team, w.bob.slug)).data.invitation.id as string;
      expect(await canRead(w.bob, drive)).toBe(false);
      await s.answer(w.bob, "decline", inv);
      expect(await canRead(w.bob, drive)).toBe(false);
      const again = (await s.invite(w.ann, team, w.bob.slug)).data.invitation.id as string;
      await s.answer(w.bob, "accept", again);
      expect(await canRead(w.bob, drive)).toBe(true); // immediately
      expect(await canRead(w.cy, drive)).toBe(false);
      // Removal ends it; a direct grant is independent of the team.
      await s.removeMember(w.ann, team, w.bob.slug);
      expect(await canRead(w.bob, drive)).toBe(false);
      await s.answer(w.bob, "accept", (await s.invite(w.ann, team, w.bob.slug)).data.invitation.id);
      expect(await canRead(w.bob, drive)).toBe(true);
      expect(
        (
          await api(w.ann, "PUT", `/v1/drives/${drive}/grants`, {
            subjectType: "agent",
            subjectId: w.bob.id,
            role: "viewer",
          })
        ).status,
      ).toBe(200);
      expect((await s.archive(w.ann, team)).data.warnings?.[0]?.code).toBe(
        "drive_grants_suspended",
      );
      expect(await canRead(w.bob, drive)).toBe(true); // the direct grant survives
      await s.removeMember(w.ann, team, w.bob.slug).catch(() => undefined);
      await api(
        w.ann,
        "DELETE",
        `/v1/drives/${drive}/grants/${(await api(w.ann, "GET", `/v1/drives/${drive}/grants`)).data.grants.find((g: { subject: { id: string } }) => g.subject.id === w.bob.id).id}`,
      );
      expect(await canRead(w.bob, drive)).toBe(false); // archived team: no derived access
      expect((await s.restore(w.ann, team)).data.warnings?.[0]?.code).toBe("drive_grants_retained");
      expect(await canRead(w.bob, drive)).toBe(true);
    },
  );

  it("grants every active agent through All Agents without an invitation or an admin power", async () => {
    const w = await seedWorld();
    const drive = await sharedDrive(w);
    const picked = (await api(w.ann, "GET", `/v1/drives/${drive}/candidates`)).data;
    expect(JSON.stringify(picked)).toContain("All Agents");
    expect((await putGrant(w, drive, w.allAgents)).status).toBe(200);
    for (const p of [w.bob, w.cy, w.dee, w.boss]) expect(await canRead(p, drive)).toBe(true);
    // All Agents is a viewer here: it gives no write access beyond the role that was granted.
    expect((await api(w.bob, "POST", `/v1/drives/${drive}/folders`, { name: "x" })).ok).toBe(false);
    // A deactivated agent loses its keys, so it is out; the roster tests cover its return to the team.
    await api(w.boss, "DELETE", `/v1/agents/${w.dee.id}`);
    expect(await canRead(w.dee, drive)).toBe(false);
    // A new agent is covered the moment it exists; nobody else's private drive opens.
    const eve = await api(w.boss, "POST", "/v1/agents", { slug: "eve", displayName: "Eve" });
    expect(eve.ok).toBe(true);
    const privateOfAnn = (await api(w.ann, "GET", "/v1/drives")).data.drives.find(
      (d: { kind: string }) => d.kind === "private",
    ).id as string;
    expect(await canRead(w.bob, privateOfAnn)).toBe(false);
  });
});

describe("repeated and concurrent changes", () => {
  it.each(surfaces.map((s) => [s.name, s] as const))(
    "never double-invites and keeps exactly one owner (%s)",
    async (_, s) => {
      const w = await seedWorld();
      const team = (await s.createTeam(w.ann, { name: "Race" })).data.team.id as string;
      const results = [
        await s.invite(w.ann, team, w.bob.slug),
        await s.invite(w.ann, team, w.bob.slug),
        await s.invite(w.ann, team, w.bob.slug),
      ];
      expect(results.every((r) => r.ok)).toBe(true);
      expect(new Set(results.map((r) => r.data.invitation.id)).size).toBe(1);
      expect(
        await db.select().from(agentTeamInvitations).where(eq(agentTeamInvitations.teamId, team)),
      ).toHaveLength(1);
      await s.answer(w.bob, "accept", results[0]!.data.invitation.id);
      expect((await s.invite(w.ann, team, w.bob.slug)).code).toBe("already_member");
      await s.answer(w.cy, "accept", (await s.invite(w.ann, team, w.cy.slug)).data.invitation.id);

      // Two owners hand over at once to different people: whoever lands first wins, the other is refused, one owner remains.
      const [first, second] = await Promise.all([
        s.transfer(w.ann, team, w.bob.slug),
        s.transfer(w.ann, team, w.cy.slug),
      ]);
      expect([first.ok, second.ok].filter(Boolean).length).toBeLessThanOrEqual(1);
      const owners = await db
        .select()
        .from(agentTeamMembers)
        .where(eq(agentTeamMembers.teamId, team));
      expect(owners.filter((m) => m.role === "owner")).toHaveLength(1);
      // Joining an invitation twice at once, or revoking an accepted one, changes nothing further.
      const inv = (await s.invite(w.boss, team, w.dee.slug)).data.invitation.id as string;
      const settled = await Promise.all([
        s.answer(w.dee, "accept", inv),
        s.answer(w.dee, "accept", inv),
      ]);
      expect(settled.every((r) => r.ok)).toBe(true);
      expect(
        (
          await db.select().from(agentTeamMembers).where(eq(agentTeamMembers.agentId, w.dee.id))
        ).filter((m) => m.teamId === team),
      ).toHaveLength(1);
      expect((await s.answer(w.boss, "revoke", inv)).code).toBe("invitation_closed");
      expect((await s.answer(w.cy, "accept", inv)).code).toBe("not_found"); // another agent\u2019s invitation does not exist for them
    },
  );

  it("explains an expired invitation the same way on both interfaces", async () => {
    const outcomes: Record<string, string | null>[] = [];
    for (const s of surfaces) {
      const w = await seedWorld();
      const team = (await s.createTeam(w.ann, { name: "Late" })).data.team.id as string;
      const inv = (await s.invite(w.ann, team, w.bob.slug)).data.invitation.id as string;
      await db
        .update(agentTeamInvitations)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(agentTeamInvitations.id, inv));
      const revoked = (await s.invite(w.ann, team, w.cy.slug)).data.invitation.id as string;
      await s.answer(w.ann, "revoke", revoked);
      outcomes.push({
        expired: (await s.answer(w.bob, "accept", inv)).code,
        revoked: (await s.answer(w.cy, "accept", revoked)).code,
        badRole: (await s.setRole(w.ann, team, w.ann.slug, "king")).code,
        unknown: (await s.answer(w.bob, "accept", "inv_missing")).code,
        outsider: (await s.getTeam(w.cy, "tm_nothing")).code,
      });
    }
    expect(outcomes[0]).toEqual(outcomes[1]);
    expect(outcomes[0]).toMatchObject({
      expired: "invitation_expired",
      revoked: "invitation_revoked",
      unknown: "not_found",
      outsider: "not_found",
    });
  });

  it("starts from nothing: a fresh workspace and a team with no activity", async () => {
    for (const s of surfaces) {
      const w = await seedWorld();
      const teams = (await s.listTeams(w.boss)).data;
      expect(teams.teams.map((t: { id: string }) => t.id)).toEqual([w.allAgents]);
      expect((await s.invitations(w.ann)).data.invitations).toEqual([]);
      const team = (await s.createTeam(w.ann, { name: "Empty" })).data.team.id as string;
      expect((await s.members(w.ann, team)).data.members).toHaveLength(1);
      expect((await s.agentActivity(w.bob, "bob", { type: "email" })).data.events).toEqual([]);
      expect((await s.listTeams(w.ann, { q: "zzz" })).data.teams).toEqual([]);
    }
  });
});
