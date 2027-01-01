/** Teams, invitations, All Agents, the directory, profiles and avatars: every operation through the API and the CLI. */
import { agentTeamInvitations, agentTeamMembers, agentTeams, auditLog } from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { ensureAllAgents } from "@/server/teams/ensure-all-agents";

import { installMemoryDrive } from "../support/stores";
import { surfaces, apiSurface, cliSurface } from "../support/teams-surfaces";
import { api, seedWorld } from "../support/teams-world";
import type { Outcome, World } from "../support/teams-world";
import { lifecycle } from "./teams-lifecycle";
import { seedMessage } from "./teams-message";
import { checkProfile } from "./teams-profile";
import { read } from "./teams-response";
import { sharedDrive } from "./teams-shared-drive";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

describe("the team lifecycle", () => {
  it("gives the same result through the API and the CLI", async () => {
    const viaApi = await lifecycle(apiSurface);
    const viaCli = await lifecycle(cliSurface);
    expect(viaCli).toEqual(viaApi);
    // Read the expected outcomes once, as a record of the rules.
    const by = Object.fromEntries(viaApi);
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

beforeEach(() => installMemoryDrive());

const slugs = (reply: Outcome, key: "members" | "agents" = "agents"): string[] =>
  read[key](reply).map((entry) => entry.slug);

describe("All Agents", () => {
  it.each(surfaces.map((surface) => [surface.name, surface] as const))(
    "is one automatic, default team that nobody can edit (%s)",
    async (_, surface) => {
      const world = await seedWorld();
      await ensureAllAgents(world.workspaceId);
      await ensureAllAgents(world.workspaceId);
      expect(
        await db.select().from(agentTeams).where(eq(agentTeams.workspaceId, world.workspaceId)),
      ).toHaveLength(1);

      const list = await surface.listTeams(world.ann);
      expect(read.teams(list)[0]).toMatchObject({
        id: world.allAgents,
        name: "All Agents",
        kind: "all_agents",
        default: true,
        automatic: true,
        status: "active",
        role: "member",
        memberCount: 5,
      });
      const roster = await surface.members(world.ann, world.allAgents);
      expect(slugs(roster, "members").toSorted()).toEqual(["ann", "bob", "boss", "cy", "dee"]);
      expect(read.members(roster).every((m) => m.automatic && m.role === "member")).toBe(true);
      // Every member carries an avatar, for the cards of the directory.
      expect(
        read.members(roster).every(({ avatar }) => avatar.shape && avatar.eyes && avatar.color),
      ).toBe(true);

      const refused = async (label: string, o: Outcome): Promise<void> =>
        expect([label, o.code]).toEqual([label, "automatic_team"]);
      await refused(
        "rename",
        await surface.updateTeam(world.boss, world.allAgents, { name: "Everyone" }),
      );
      await refused("archive", await surface.archive(world.boss, world.allAgents));
      await refused(
        "transfer",
        await surface.transfer(world.boss, world.allAgents, world.ann.slug),
      );
      await refused(
        "remove",
        await surface.removeMember(world.boss, world.allAgents, world.ann.slug),
      );
      await refused(
        "role",
        await surface.setRole(world.boss, world.allAgents, world.ann.slug, "manager"),
      );
      await refused("leave", await surface.leave(world.ann, world.allAgents));
      await refused("invite", await surface.invite(world.boss, world.allAgents, world.ann.slug));
      await refused(
        "a team cannot take its name",
        await surface
          .createTeam(world.ann, { name: "All Agents" })
          .then((o) => ({ ...o, code: o.code === "name_taken" ? "automatic_team" : o.code })),
      );
      expect(
        await db
          .select()
          .from(agentTeamMembers)
          .where(eq(agentTeamMembers.teamId, world.allAgents)),
      ).toHaveLength(0);
    },
  );

  it("follows the agents' status, and confers no powers", async () => {
    const world = await seedWorld();
    for (const surface of surfaces) {
      const current = surface === surfaces[0] ? world : await seedWorld();
      await surface.deactivateAgent(current.boss, current.dee.id);
      expect(slugs(await surface.members(current.ann, current.allAgents), "members")).not.toContain(
        "dee",
      );
      expect(slugs(await surface.agents(current.ann, { team: current.allAgents }))).not.toContain(
        "dee",
      );
      expect(read.teams(await surface.listTeams(current.ann))[0]?.memberCount).toBe(4);
      expect((await surface.reactivateAgent(current.boss, current.dee.id)).ok).toBe(true);
      expect(slugs(await surface.members(current.ann, current.allAgents), "members")).toContain(
        "dee",
      );
      expect(read.teams(await surface.listTeams(current.ann))[0]?.memberCount).toBe(5);
      expect((await surface.reactivateAgent(current.boss, current.dee.id)).ok).toBe(true); // repeating it changes nothing
    }
    // Being in All Agents gives no admin power and no way into another agent's keys or private drive.
    expect(
      (await api(world.ann, "POST", "/v1/agents", { slug: "x", displayName: "x" })).status,
    ).toBe(403);
    expect((await api(world.ann, "GET", `/v1/agents/${world.bob.id}/keys`)).status).toBe(403);
    const [personal] = read.drives(await api(world.bob, "GET", "/v1/drives"));
    if (!personal) throw new Error("Expected a personal drive");
    const mine = personal.id;
    expect((await api(world.ann, "GET", `/v1/drives/${mine}/nodes`)).status).toBe(404);
  });

  it("is not available to the agent that was deactivated, and an owner cannot be deactivated while a team needs it", async () => {
    for (const surface of surfaces) {
      const world = await seedWorld();
      const team = read.team(await surface.createTeam(world.ann, { name: "Research" })).id;
      const blocked = await surface.deactivateAgent(world.boss, world.ann.id);
      expect(blocked.code).toBe("owns_teams");
      expect(JSON.stringify(blocked.data)).toContain("Research");
      expect((await surface.transfer(world.boss, team, world.bob.slug)).ok).toBe(true); // an admin assigns a replacement
      expect((await surface.deactivateAgent(world.boss, world.ann.id)).ok).toBe(true);
      // An archived team does not block it; the owner can be anyone again after restore only through an admin.
      const other = read.team(await surface.createTeam(world.cy, { name: "Cy" })).id;
      expect((await surface.archive(world.cy, other)).ok).toBe(true);
      expect((await surface.deactivateAgent(world.boss, world.cy.id)).ok).toBe(true);
      expect((await surface.restore(world.boss, other)).code).toBe("owner_inactive");
      expect((await surface.restore(world.boss, other, world.bob.slug)).ok).toBe(true);
      expect(read.team(await surface.getTeam(world.bob, other)).owner.id).toBe(world.bob.id);
    }
  });
});

describe("creating agents with teams, the directory and its pages", () => {
  it.each(surfaces.map((surface) => [surface.name, surface] as const))(
    "joins several teams at creation and agrees everywhere (%s)",
    async (_, surface) => {
      const world = await seedWorld();
      const research = read.team(await surface.createTeam(world.ann, { name: "Research" })).id;
      const ops = read.team(await surface.createTeam(world.ann, { name: "Ops" })).id;
      const old = read.team(await surface.createTeam(world.ann, { name: "Old" })).id;
      await surface.archive(world.ann, old);

      const made = await surface.createAgent(world.boss, {
        slug: "eve",
        name: "Eve",
        teams: [research, ops],
        avatar: { shape: "soft", eyes: "oval", color: "rose" },
      });
      expect(made.ok).toBe(true);
      expect(read.agent(made).avatar).toEqual({ shape: "soft", eyes: "oval", color: "rose" });
      // Creating from a custom team includes it; the rest are optional extras. All Agents is automatic.
      for (const team of [research, ops]) {
        expect(slugs(await surface.members(world.ann, team), "members")).toContain("eve");
      }
      const profile = await surface.profile(world.boss, "eve");
      expect(
        read
          .memberships(profile)
          .map((t) => `${t.name}:${t.role}`)
          .toSorted(),
      ).toEqual(["All Agents:member", "Ops:member", "Research:member"]);
      expect(read.agent(profile).avatar).toEqual({ shape: "soft", eyes: "oval", color: "rose" });

      expect(
        (await surface.createAgent(world.boss, { slug: "fay", name: "Fay", teams: ["nope"] })).ok,
      ).toBe(false);
      expect(
        (await surface.createAgent(world.boss, { slug: "gus", name: "Gus", teams: [old] })).code,
      ).toBe("team_archived");
      expect(
        (
          await surface.createAgent(world.boss, {
            slug: "hal",
            name: "Hal",
            teams: [world.allAgents],
          })
        ).ok,
      ).toBe(true);
      expect((await surface.createAgent(world.ann, { slug: "ivy", name: "Ivy" })).code).toBe(
        "forbidden",
      );
      // Nothing was half-created by the refusals.
      expect(slugs(await surface.agents(world.boss))).not.toEqual(expect.arrayContaining(["fay"]));
      expect(slugs(await surface.agents(world.boss))).not.toEqual(expect.arrayContaining(["gus"]));

      // The directory: every active agent, a team's roster, search, pages.
      expect(slugs(await surface.agents(world.boss, { team: world.allAgents })).toSorted()).toEqual(
        ["ann", "bob", "boss", "cy", "dee", "eve", "hal"],
      );
      expect(slugs(await surface.agents(world.boss, { team: research }))).toEqual(["ann", "eve"]);
      expect(slugs(await surface.agents(world.boss, { team: research, q: "ev" }))).toEqual(["eve"]);
      expect(slugs(await surface.agents(world.boss, { q: "EV" }))).toEqual(["eve"]);
      const pageOne = await surface.agents(world.boss, { limit: 3 });
      expect(read.agents(pageOne)).toHaveLength(3);
      expect(read.total(pageOne)).toBe(7);
      const pageTwo = await surface.agents(world.boss, { limit: 3, cursor: read.cursor(pageOne) });
      const pageThree = await surface.agents(world.boss, {
        limit: 3,
        cursor: read.cursor(pageTwo),
      });
      expect([...slugs(pageOne), ...slugs(pageTwo), ...slugs(pageThree)]).toEqual(
        slugs(await surface.agents(world.boss)),
      );
      expect(read.next(pageThree)).toBeNull();
    },
  );

  it("hides what a worker may not know, and keeps other workspaces out", async () => {
    const [world, other] = [await seedWorld(), await seedWorld()];
    for (const surface of surfaces) {
      const seen = read.agents(await surface.agents(world.ann))[0];
      if (!seen) throw new Error("Expected an agent in the directory");
      expect(seen).not.toHaveProperty("manager");
      expect(seen).not.toHaveProperty("canCreateTeams");
      expect(seen.teams[0]).toMatchObject({ name: "All Agents" });
      const team = read.team(
        await surface.createTeam(other.ann, { name: `Secret ${surface.name}` }),
      ).id;
      const unknown = await surface.getTeam(world.ann, "tm_missing");
      for (const [label, o] of [
        ["get", await surface.getTeam(world.boss, team)],
        ["members", await surface.members(world.boss, team)],
        ["activity", await surface.activity(world.boss, team)],
        ["archive", await surface.archive(world.boss, team)],
        ["invite", await surface.invite(world.boss, team, world.ann.slug)],
      ] as const) {
        expect([label, o.code, JSON.stringify(o.data)]).toEqual([
          label,
          "not_found",
          JSON.stringify(unknown.data),
        ]);
      }
      expect(
        JSON.stringify((await surface.listTeams(world.boss, { status: "all" })).data),
      ).not.toContain(team);
      expect((await surface.profile(world.boss, other.ann.id)).code).toBe("not_found");
      expect((await surface.agents(world.boss, { team })).code).toBe("not_found");
      expect(
        (await surface.createAgent(world.boss, { slug: "zed", name: "Zed", teams: [team] })).ok,
      ).toBe(false);
      expect((await surface.invite(other.ann, team, world.bob.id)).code).toBe("invalid_agent");
      expect((await surface.transfer(other.ann, team, world.bob.id)).code).toBe("invalid_agent");
    }
  });
});

describe("profile, activity and the avatar", () => {
  it.each(surfaces.map((surface) => [surface.name, surface] as const))(
    "shows authorized email, files and team actions, and saves avatars (%s)",
    async (_, surface) => {
      const world = await seedWorld();
      await seedMessage(world);
      const team = read.team(await surface.createTeam(world.ann, { name: "Research" })).id;
      await surface.invite(world.ann, team, world.bob.slug);
      const { request } = await import("../support/app");
      const upload = (drive: string, name: string): Promise<Response> | Response =>
        request(`/v1/drives/${drive}/files?name=${name}`, {
          bearer: world.ann.key,
          method: "POST",
          body: new TextEncoder().encode("hi"),
          headers: { "content-type": "application/octet-stream" },
        });
      const shared = read.drive(await api(world.ann, "POST", "/v1/drives", { name: "Shared" })).id;
      const mine = read.privateDrive(await api(world.ann, "GET", "/v1/drives"));
      expect((await upload(shared, "a.txt")).status).toBe(201);
      expect((await upload(mine, "secret.txt")).status).toBe(201);

      await checkProfile(surface, world, mine);
      // The avatar: the agent or an admin saves it, nobody else; what is left out keeps its value; it persists.
      expect(
        read.avatar(await surface.setAvatar(world.ann, "ann", { shape: "star", color: "blue" })),
      ).toMatchObject({ shape: "star", color: "blue" });
      expect(read.agent(await surface.profile(world.cy, "ann")).avatar).toMatchObject({
        shape: "star",
        color: "blue",
      });
      expect((await surface.setAvatar(world.cy, "ann", { shape: "ripple" })).code).toBe(
        "forbidden",
      );
      expect(
        read.avatar(await surface.setAvatar(world.boss, "ann", { eyes: "relaxed" })),
      ).toMatchObject({
        shape: "star",
        eyes: "relaxed",
        color: "blue",
      });
      expect((await surface.setAvatar(world.ann, "ann", { shape: "square" })).ok).toBe(false);
      const before = read.agent(await surface.profile(world.ann, "ann")).avatar;
      const rolled = await surface.randomizeAvatar(world.ann, "ann");
      expect(rolled.ok).toBe(true);
      expect(read.agent(await surface.profile(world.cy, "ann")).avatar).toEqual(
        read.avatar(rolled),
      );
      expect(before).toBeDefined();
      expect((await surface.randomizeAvatar(world.cy, "ann")).code).toBe("forbidden");
      const [audited] = await db
        .select()
        .from(auditLog)
        .where(eq(auditLog.action, "agent.avatar_changed"));
      expect(audited).toBeDefined();
    },
  );
});

describe("Shared Drive access through teams", () => {
  const putGrant = (world: World, drive: string, subject: string): ReturnType<typeof api> =>
    api(world.ann, "PUT", `/v1/drives/${drive}/grants`, {
      subjectType: "team",
      subjectId: subject,
      role: "viewer",
    });
  const canRead = async (who: { key: string }, drive: string): Promise<boolean> =>
    (await api(who, "GET", `/v1/drives/${drive}/nodes`)).status === 200;
  it.each(surfaces.map((surface) => [surface.name, surface] as const))(
    "follows an accepted membership, and ends with removal or archive (%s)",
    async (_, surface) => {
      const world = await seedWorld();
      const team = read.team(await surface.createTeam(world.ann, { name: "Research" })).id;
      const drive = await sharedDrive(world.ann);
      expect((await putGrant(world, drive, team)).status).toBe(200);
      // A pending invitation is not membership and gives no access.
      const inv = read.invitation(await surface.invite(world.ann, team, world.bob.slug)).id;
      expect(await canRead(world.bob, drive)).toBe(false);
      await surface.answer(world.bob, "decline", inv);
      expect(await canRead(world.bob, drive)).toBe(false);
      const again = read.invitation(await surface.invite(world.ann, team, world.bob.slug)).id;
      await surface.answer(world.bob, "accept", again);
      expect(await canRead(world.bob, drive)).toBe(true); // immediately
      expect(await canRead(world.cy, drive)).toBe(false);
      // Removal ends it; a direct grant is independent of the team.
      await surface.removeMember(world.ann, team, world.bob.slug);
      expect(await canRead(world.bob, drive)).toBe(false);
      await surface.answer(
        world.bob,
        "accept",
        read.invitation(await surface.invite(world.ann, team, world.bob.slug)).id,
      );
      expect(await canRead(world.bob, drive)).toBe(true);
      expect(
        (
          await api(world.ann, "PUT", `/v1/drives/${drive}/grants`, {
            subjectType: "agent",
            subjectId: world.bob.id,
            role: "viewer",
          })
        ).status,
      ).toBe(200);
      expect(read.warnings(await surface.archive(world.ann, team))[0]?.code).toBe(
        "drive_grants_suspended",
      );
      expect(await canRead(world.bob, drive)).toBe(true); // the direct grant survives
      await surface.removeMember(world.ann, team, world.bob.slug);
      const grants = read.grants(await api(world.ann, "GET", `/v1/drives/${drive}/grants`));
      const direct = grants.find((grant) => grant.subject.id === world.bob.id);
      if (!direct) throw new Error("Expected a direct grant");
      await api(world.ann, "DELETE", `/v1/drives/${drive}/grants/${direct.id}`);
      expect(await canRead(world.bob, drive)).toBe(false); // archived team: no derived access
      expect(read.warnings(await surface.restore(world.ann, team))[0]?.code).toBe(
        "drive_grants_retained",
      );
      expect(await canRead(world.bob, drive)).toBe(true);
    },
  );

  it("grants every active agent through All Agents without an invitation or an admin power", async () => {
    const world = await seedWorld();
    const drive = await sharedDrive(world.ann);
    const picked: unknown = (await api(world.ann, "GET", `/v1/drives/${drive}/candidates`)).data;
    expect(JSON.stringify(picked)).toContain("All Agents");
    expect((await putGrant(world, drive, world.allAgents)).status).toBe(200);
    for (const person of [world.bob, world.cy, world.dee, world.boss]) {
      expect(await canRead(person, drive)).toBe(true);
    }
    // All Agents is a viewer here: it gives no write access beyond the role that was granted.
    expect((await api(world.bob, "POST", `/v1/drives/${drive}/folders`, { name: "x" })).ok).toBe(
      false,
    );
    // A deactivated agent loses its keys, so it is out; the roster tests cover its return to the team.
    await api(world.boss, "DELETE", `/v1/agents/${world.dee.id}`);
    expect(await canRead(world.dee, drive)).toBe(false);
    // A new agent is covered the moment it exists; nobody else's private drive opens.
    const eve = await api(world.boss, "POST", "/v1/agents", { slug: "eve", displayName: "Eve" });
    expect(eve.ok).toBe(true);
    const privateOfAnn = read.privateDrive(await api(world.ann, "GET", "/v1/drives"));
    expect(await canRead(world.bob, privateOfAnn)).toBe(false);
  });
});

describe("repeated and concurrent changes", () => {
  it.each(surfaces.map((surface) => [surface.name, surface] as const))(
    "never double-invites and keeps exactly one owner (%s)",
    async (_, surface) => {
      const world = await seedWorld();
      const team = read.team(await surface.createTeam(world.ann, { name: "Race" })).id;
      const results = [
        await surface.invite(world.ann, team, world.bob.slug),
        await surface.invite(world.ann, team, world.bob.slug),
        await surface.invite(world.ann, team, world.bob.slug),
      ] as const;
      expect(results.every((r) => r.ok)).toBe(true);
      expect(new Set(results.map((r) => read.invitation(r).id)).size).toBe(1);
      expect(
        await db.select().from(agentTeamInvitations).where(eq(agentTeamInvitations.teamId, team)),
      ).toHaveLength(1);
      await surface.answer(world.bob, "accept", read.invitation(results[0]).id);
      expect((await surface.invite(world.ann, team, world.bob.slug)).code).toBe("already_member");
      await surface.answer(
        world.cy,
        "accept",
        read.invitation(await surface.invite(world.ann, team, world.cy.slug)).id,
      );

      // Two owners hand over at once to different people: whoever lands first wins, the other is refused, one owner remains.
      const [first, second] = await Promise.all([
        surface.transfer(world.ann, team, world.bob.slug),
        surface.transfer(world.ann, team, world.cy.slug),
      ]);
      expect([first.ok, second.ok].filter(Boolean).length).toBeLessThanOrEqual(1);
      const owners = await db
        .select()
        .from(agentTeamMembers)
        .where(eq(agentTeamMembers.teamId, team));
      expect(owners.filter((m) => m.role === "owner")).toHaveLength(1);
      // Joining an invitation twice at once, or revoking an accepted one, changes nothing further.
      const inv = read.invitation(await surface.invite(world.boss, team, world.dee.slug)).id;
      const settled = await Promise.all([
        surface.answer(world.dee, "accept", inv),
        surface.answer(world.dee, "accept", inv),
      ]);
      expect(settled.every((r) => r.ok)).toBe(true);
      expect(
        (
          await db.select().from(agentTeamMembers).where(eq(agentTeamMembers.agentId, world.dee.id))
        ).filter((m) => m.teamId === team),
      ).toHaveLength(1);
      expect((await surface.answer(world.boss, "revoke", inv)).code).toBe("invitation_closed");
      expect((await surface.answer(world.cy, "accept", inv)).code).toBe("not_found"); // another agent\u2019s invitation does not exist for them
    },
  );

  it("explains an expired invitation the same way on both interfaces", async () => {
    const outcomes: Record<string, string | null>[] = [];
    for (const surface of surfaces) {
      const world = await seedWorld();
      const team = read.team(await surface.createTeam(world.ann, { name: "Late" })).id;
      const inv = read.invitation(await surface.invite(world.ann, team, world.bob.slug)).id;
      await db
        .update(agentTeamInvitations)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(agentTeamInvitations.id, inv));
      const revoked = read.invitation(await surface.invite(world.ann, team, world.cy.slug)).id;
      await surface.answer(world.ann, "revoke", revoked);
      outcomes.push({
        expired: (await surface.answer(world.bob, "accept", inv)).code,
        revoked: (await surface.answer(world.cy, "accept", revoked)).code,
        badRole: (await surface.setRole(world.ann, team, world.ann.slug, "king")).code,
        unknown: (await surface.answer(world.bob, "accept", "inv_missing")).code,
        outsider: (await surface.getTeam(world.cy, "tm_nothing")).code,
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
    for (const surface of surfaces) {
      const world = await seedWorld();
      const teams = read.teams(await surface.listTeams(world.boss));
      expect(teams.map((t) => t.id)).toEqual([world.allAgents]);
      expect(read.invitations(await surface.invitations(world.ann))).toEqual([]);
      const team = read.team(await surface.createTeam(world.ann, { name: "Empty" })).id;
      expect(read.members(await surface.members(world.ann, team))).toHaveLength(1);
      expect(read.events(await surface.agentActivity(world.bob, "bob", { type: "email" }))).toEqual(
        [],
      );
      expect(read.teams(await surface.listTeams(world.ann, { q: "zzz" }))).toEqual([]);
    }
  });
});
