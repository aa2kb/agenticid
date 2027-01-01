/**
 * Acceptance scenarios for teams (issue #75) on isolated fixtures: each scenario builds its own workspaces, never
 * touches shared data, and runs the same steps through the HTTP API and through the real CLI.
 * Covers: a new workspace, a reactivated member, 10-row Cards pagination, email and file visibility by permission,
 * Shared Drive access by custom team, All Agents and direct grants (and their revocation), repeated and concurrent
 * changes, cross-workspace denials, and key issuance for another agent.
 */
import {
  agentTeamInvitations,
  agentTeamMembers,
  agentTeams,
  agents,
  apiKeys,
  mailboxes,
  workspaces,
} from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { and, db, eq } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { hashKey, newKeySecret, shownPrefix } from "@/server/keys/secret";

import { installMemoryDrive } from "../support/stores";
import { surfaces } from "../support/teams-surfaces";
import { api, cli, seedWorld } from "../support/teams-world";
import type { Outcome, Person, World } from "../support/teams-world";
import { checkDriveDenials } from "./teams-drive-denials";
import { driveGrants } from "./teams-grants";
import { seedMessage } from "./teams-message";
import { read } from "./teams-response";
import { sharedDrive } from "./teams-shared-drive";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

beforeEach(() => installMemoryDrive());

const each = surfaces.map((surface) => [surface.name, surface] as const);
const slugs = (reply: Outcome): string[] => read.members(reply).map((entry) => entry.slug);
const canRead = async (who: { key: string }, drive: string): Promise<boolean> =>
  (await api(who, "GET", `/v1/drives/${drive}/nodes`)).status === 200;
const canWrite = async (who: { key: string }, drive: string): Promise<boolean> =>
  (
    await api(who, "POST", `/v1/drives/${drive}/folders`, {
      name: `f${Math.random().toString(36).slice(2, 8)}`,
    })
  ).status === 201;

/** A new key for an agent, issued by the manager key (the agent's other keys keep working). */
const freshKey = async (world: World, agent: Person): Promise<Person> => ({
  ...agent,
  key: read.key(await api(world.boss, "POST", `/v1/agents/${agent.id}/keys`)),
});

/** A workspace with its agents and keys but without the All Agents row, which a new workspace gets on first use. */
async function bareWorkspace(): Promise<World> {
  const name = `bare${Math.random().toString(36).slice(2, 8)}`;
  const workspaceId = `ws_${name}`;
  const now = new Date();
  await db.insert(workspaces).values({
    id: workspaceId,
    slug: `${name}-co`,
    name,
    mailDomain: "mail.agenticid.cloud",
    teamUuid: crypto.randomUUID(),
    createdAt: now,
  });
  const person = async (slug: string, manager = false): Promise<Person> => {
    const id = `ag_${name}_${slug}`;
    const key = newKeySecret();
    await db.insert(agents).values({
      id,
      workspaceId,
      slug,
      displayName: slug,
      permissions: manager ? "agents:write" : "",
      createdAt: now,
    });
    await db.insert(mailboxes).values({
      id: `mb_${id}`,
      workspaceId,
      agentId: id,
      address: `${slug}.${name}-co@mail.agenticid.cloud`,
      createdAt: now,
    });
    await db.insert(apiKeys).values({
      id: `key_${id}`,
      workspaceId,
      agentId: id,
      hash: await hashKey(key),
      prefix: shownPrefix(key),
      scopes: manager ? "mail:self drive:self agents:write" : "mail:self drive:self",
      createdAt: now,
    });
    return { id, slug, key };
  };
  return {
    workspaceId,
    suffix: name,
    boss: await person("boss", true),
    ann: await person("ann"),
    bob: await person("bob"),
    cy: await person("cy"),
    dee: await person("dee"),
    allAgents: allAgentsId(workspaceId),
  };
}

describe("a new workspace", () => {
  it.each(each)(
    "gets All Agents on first use, and puts a new agent in it at once (%s)",
    async (_, surface) => {
      // A workspace just created (or made before teams existed): agents, but no team row yet.
      const world = await bareWorkspace();
      expect(
        await db.select().from(agentTeams).where(eq(agentTeams.workspaceId, world.workspaceId)),
      ).toHaveLength(0);

      const list = await surface.listTeams(world.ann);
      expect(read.teams(list).map((t) => t.id)).toEqual([world.allAgents]);
      expect(read.teams(list)[0]).toMatchObject({
        kind: "all_agents",
        default: true,
        automatic: true,
        memberCount: 5,
        role: "member",
      });
      expect(
        await db.select().from(agentTeams).where(eq(agentTeams.workspaceId, world.workspaceId)),
      ).toHaveLength(1);

      const eve = await surface.createAgent(world.boss, { slug: "eve", name: "Eve" });
      expect(eve.ok).toBe(true);
      expect(slugs(await surface.members(world.ann, world.allAgents))).toContain("eve");
      expect(read.memberships(await surface.profile(world.boss, "eve")).map((t) => t.name)).toEqual(
        ["All Agents"],
      );
      expect(read.teams(await surface.listTeams(world.ann))[0]?.memberCount).toBe(6);
      // Nothing else exists yet: no invitations, no custom teams, an empty team feed.
      expect(read.invitations(await surface.invitations(world.ann))).toEqual([]);
      expect(
        read.teams(await surface.listTeams(world.ann, { mine: true })).map((t) => t.id),
      ).toEqual([world.allAgents]);
      expect(read.events(await surface.activity(world.boss, world.allAgents))).toEqual([]);
    },
  );
});

describe("a reactivated member", () => {
  it.each(each)(
    "comes back with the same role and team Drive access once it has a new key (%s)",
    async (_, surface) => {
      const world = await seedWorld();
      const team = read.team(await surface.createTeam(world.ann, { name: "Research" })).id;
      for (const p of [world.bob, world.cy]) {
        await surface.answer(
          p,
          "accept",
          read.invitation(await surface.invite(world.ann, team, p.slug)).id,
        );
      }
      expect((await surface.setRole(world.ann, team, world.cy.slug, "manager")).ok).toBe(true);
      const drive = await sharedDrive(world.ann);
      expect(
        (
          await api(world.ann, "PUT", `/v1/drives/${drive}/grants`, {
            subjectType: "team",
            subjectId: team,
            role: "viewer",
          })
        ).status,
      ).toBe(200);
      expect(await canRead(world.cy, drive)).toBe(true);

      expect((await surface.deactivateAgent(world.boss, world.cy.id)).ok).toBe(true);
      expect((await api(world.cy, "GET", "/v1/me")).status).toBe(401); // keys revoked: the agent cannot act
      const away = read
        .members(await surface.members(world.ann, team))
        .find((m) => m.slug === "cy");
      expect(away).toMatchObject({ status: "deactivated", role: "manager" }); // kept in the roster, flagged
      expect(slugs(await surface.members(world.ann, world.allAgents))).not.toContain("cy");

      expect((await surface.reactivateAgent(world.boss, world.cy.id)).ok).toBe(true);
      expect((await api(world.cy, "GET", "/v1/me")).status).toBe(401); // the old key stays revoked
      const back = await freshKey(world, world.cy);
      expect((await api(back, "GET", "/v1/me")).status).toBe(200);
      expect(
        read.members(await surface.members(world.ann, team)).find((m) => m.slug === "cy"),
      ).toMatchObject({ status: "active", role: "manager" });
      expect(slugs(await surface.members(world.ann, world.allAgents))).toContain("cy");
      expect(await canRead(back, drive)).toBe(true);
      // The manager role works again: it can invite.
      expect((await surface.invite(back, team, world.dee.slug)).ok).toBe(true);
      expect(
        read
          .memberships(await surface.profile(world.boss, "cy"))
          .map((t) => t.name)
          .toSorted(),
      ).toEqual(["All Agents", "Research"]);
    },
  );
});

describe("Cards pagination", () => {
  /** One team with `n` more agents, added straight to the database so a team holds more than a screenful. */
  async function bigTeam(world: World, n: number): Promise<string> {
    const team = read.team(await api(world.ann, "POST", "/v1/teams", { name: "Big" })).id;
    const at = new Date();
    const rows = Array.from({ length: n }, (_, i) => ({
      id: `ag_${world.suffix}_m${String(i).padStart(2, "0")}`,
      workspaceId: world.workspaceId,
      slug: `m${String(i).padStart(2, "0")}`,
      displayName: `Member ${String(i).padStart(2, "0")}`,
      permissions: "" as const,
      createdAt: at,
    }));
    await db.insert(agents).values(rows);
    await db.insert(agentTeamMembers).values(
      rows.map((r) => ({
        workspaceId: world.workspaceId,
        teamId: team,
        agentId: r.id,
        role: "member" as const,
        createdAt: at,
      })),
    );
    return team;
  }

  it.each(each)(
    "pages ten rows at the width of 1, 2 or 3 columns, with no gaps or repeats (%s)",
    async (_, surface) => {
      const world = await seedWorld();
      const team = await bigTeam(world, 44); // 45 with the owner
      const everyone = slugs(await surface.members(world.ann, team, { limit: 100 }));
      expect(everyone).toHaveLength(45);
      expect(new Set(everyone).size).toBe(45);
      expect(everyone[0]).toBe("ann"); // the owner first

      // Cards hold ten rows: 10, 20 or 30 cards a page (phone, tablet, desktop).
      for (const [columns, size] of [
        [1, 10],
        [2, 20],
        [3, 30],
      ] as const) {
        const seen: string[] = [];
        let cursor: string | undefined;
        let pages = 0;
        do {
          const page = await surface.members(world.ann, team, { limit: size, cursor });
          expect(page.ok, `${columns} columns`).toBe(true);
          expect(read.total(page)).toBe(45);
          if (read.next(page) !== null) expect(read.members(page)).toHaveLength(size);
          seen.push(...slugs(page));
          cursor = read.next(page) ?? undefined;
          pages += 1;
        } while (cursor);
        expect(seen, `${columns} columns`).toEqual(everyone);
        expect(pages).toBe(Math.ceil(45 / size));
      }
      // The List view holds 25 a page; search totals the matches only; a bad cursor is refused.
      expect(read.members(await surface.members(world.ann, team, { limit: 25 }))).toHaveLength(25);
      const found = await surface.members(world.ann, team, { q: "Member 1", limit: 10 });
      expect(read.total(found)).toBe(10);
      expect(read.next(found)).toBeNull();
      // A cursor is a position: a garbled one starts from the first page instead of failing.
      expect(
        slugs(await surface.members(world.ann, team, { limit: 10, cursor: "nonsense" })),
      ).toEqual(everyone.slice(0, 10));
      // The agent directory pages the same way.
      const directory = await surface.agents(world.boss, { team, limit: 10 });
      expect(read.total(directory)).toBe(45);
      expect(read.agents(directory)).toHaveLength(10);
    },
  );
});

describe("email and file events by permission", () => {
  it.each(each)(
    "show only what each viewer may see, and follow Drive access (%s)",
    async (_, surface) => {
      const world = await seedWorld();
      await seedMessage(world);
      const team = read.team(await surface.createTeam(world.ann, { name: "Research" })).id;
      await surface.answer(
        world.bob,
        "accept",
        read.invitation(await surface.invite(world.ann, team, world.bob.slug)).id,
      );
      const drive = await sharedDrive(world.ann);
      const { request } = await import("../support/app");
      const mine = read.privateDrive(await api(world.ann, "GET", "/v1/drives"));
      await request(`/v1/drives/${mine}/files?name=secret.txt`, {
        bearer: world.ann.key,
        method: "POST",
        body: new TextEncoder().encode("hi"),
        headers: { "content-type": "application/octet-stream" },
      });

      const view = async (who: Person) => {
        const profile = await surface.profile(who, "ann");
        const files = await surface.agentActivity(who, "ann", { type: "file" });
        const email = await surface.agentActivity(who, "ann", { type: "email" });
        return {
          can: read.can(profile),
          files: read.events(files).length,
          email: read.events(email).length,
        };
      };
      expect(await view(world.ann)).toMatchObject({
        files: 2,
        email: 1,
        can: { viewEmail: true, editAvatar: true },
      });
      expect(await view(world.boss)).toMatchObject({
        files: 2,
        email: 1,
        can: { viewEmail: true },
      });
      // The same manager key after Admin removal retains its shared activity but loses private mail and files.
      await db.update(agents).set({ role: "agent" }).where(eq(agents.id, world.boss.id));
      expect(await view(world.boss)).toMatchObject({
        files: 1,
        email: 0,
        can: { viewEmail: false },
      });
      // A teammate who is not on the Shared Drive sees neither mail nor files; sharing a team is not access.
      expect(await view(world.bob)).toMatchObject({
        files: 0,
        email: 0,
        can: { viewEmail: false, editAvatar: false },
      });
      expect((await surface.event(world.bob, "ann", `email:msg_${world.suffix}`)).code).toBe(
        "not_found",
      );

      // Shared with the team: its members now see the Shared Drive's files, still no mail and no private file.
      await api(world.ann, "PUT", `/v1/drives/${drive}/grants`, {
        subjectType: "team",
        subjectId: team,
        role: "viewer",
      });
      expect(await view(world.bob)).toMatchObject({ files: 1, email: 0 });
      expect(await view(world.cy)).toMatchObject({ files: 0, email: 0 });
      const fileEvent = read.events(
        await surface.agentActivity(world.bob, "ann", { type: "file" }),
      )[0];
      if (!fileEvent) throw new Error("Expected a visible file event");
      expect(JSON.stringify(fileEvent)).not.toContain("secret.txt");
      expect((await surface.event(world.bob, "ann", fileEvent.id)).ok).toBe(true);
      expect((await surface.event(world.cy, "ann", fileEvent.id)).ok).toBe(false);
      // Shared with All Agents: everybody sees it, and revoking takes it away again.
      const all = read.grant(
        await api(world.ann, "PUT", `/v1/drives/${drive}/grants`, {
          subjectType: "team",
          subjectId: world.allAgents,
          role: "viewer",
        }),
      );
      expect(await view(world.cy)).toMatchObject({ files: 1, email: 0 });
      expect((await surface.event(world.cy, "ann", fileEvent.id)).ok).toBe(true);
      await api(world.ann, "DELETE", `/v1/drives/${drive}/grants/${all.id}`);
      expect(await view(world.cy)).toMatchObject({ files: 0, email: 0 });
      expect(await view(world.bob)).toMatchObject({ files: 1 }); // the team grant is independent
      expect((await surface.event(world.cy, "ann", fileEvent.id)).ok).toBe(false);
    },
  );
});

describe("Shared Drive access: custom team, All Agents and direct grants", () => {
  it.each(each)(
    "gives the highest role, and removing one source leaves the others (%s)",
    async (_, surface) => {
      const world = await seedWorld();
      const team = read.team(await surface.createTeam(world.ann, { name: "Research" })).id;
      await surface.answer(
        world.bob,
        "accept",
        read.invitation(await surface.invite(world.ann, team, world.bob.slug)).id,
      );
      const drive = await sharedDrive(world.ann);
      const { grant, revoke } = driveGrants(surface, drive);

      expect((await grant(world.ann, { team }, "viewer")).ok).toBe(true);
      expect((await grant(world.ann, { team: world.allAgents }, "viewer")).ok).toBe(true);
      expect((await grant(world.ann, { agent: world.bob.id }, "editor")).ok).toBe(true);
      // Viewer through All Agents (cy, dee, boss); bob is viewer through two teams and editor directly: the highest wins.
      for (const p of [world.cy, world.dee, world.boss]) {
        expect([p.slug, await canRead(p, drive), await canWrite(p, drive)]).toEqual([
          p.slug,
          true,
          false,
        ]);
      }
      expect([await canRead(world.bob, drive), await canWrite(world.bob, drive)]).toEqual([
        true,
        true,
      ]);

      // Revoke the direct editor grant: bob keeps viewing through the team and All Agents, loses writing.
      expect((await revoke(world.ann, world.bob.id)).ok).toBe(true);
      expect([await canRead(world.bob, drive), await canWrite(world.bob, drive)]).toEqual([
        true,
        false,
      ]);
      // Revoke All Agents: cy loses it, bob keeps it through the team.
      expect((await revoke(world.ann, world.allAgents)).ok).toBe(true);
      expect(await canRead(world.cy, drive)).toBe(false);
      expect(await canRead(world.bob, drive)).toBe(true);
      // All Agents and a direct grant again, then leave the team: only the independent sources remain.
      await grant(world.ann, { team: world.allAgents }, "viewer");
      await grant(world.ann, { agent: world.bob.id }, "viewer");
      await surface.removeMember(world.ann, team, world.bob.slug);
      expect(await canRead(world.bob, drive)).toBe(true);
      await revoke(world.ann, world.allAgents);
      expect(await canRead(world.bob, drive)).toBe(true); // the direct grant alone
      await revoke(world.ann, world.bob.id);
      expect(await canRead(world.bob, drive)).toBe(false);
      // Only the owner shares: the permission failures are the same on both interfaces.
      expect((await grant(world.bob, { agent: world.cy.id }, "viewer")).ok).toBe(false);
      expect((await revoke(world.bob, world.cy.id)).ok).toBe(false);
    },
  );

  it.each(each)(
    "lets a custom team be archived without touching All Agents, and a reactivated agent returns to its access (%s)",
    async (_, surface) => {
      const world = await seedWorld();
      const team = read.team(await surface.createTeam(world.ann, { name: "Research" })).id;
      await surface.answer(
        world.bob,
        "accept",
        read.invitation(await surface.invite(world.ann, team, world.bob.slug)).id,
      );
      const drive = await sharedDrive(world.ann);
      const { grant, revoke } = driveGrants(surface, drive);
      await grant(world.ann, { team }, "viewer");
      await grant(world.ann, { team: world.allAgents }, "viewer");
      expect((await surface.archive(world.ann, team)).ok).toBe(true);
      expect(await canRead(world.bob, drive)).toBe(true); // still through All Agents
      expect(await canRead(world.cy, drive)).toBe(true);
      await revoke(world.ann, world.allAgents);
      expect(await canRead(world.bob, drive)).toBe(false); // the archived team gives nothing
      await surface.restore(world.ann, team);
      expect(await canRead(world.bob, drive)).toBe(true);
      await grant(world.ann, { team: world.allAgents }, "viewer");
      expect((await surface.deactivateAgent(world.boss, world.cy.id)).ok).toBe(true);
      expect(await canRead(world.cy, drive)).toBe(false);
      await surface.reactivateAgent(world.boss, world.cy.id);
      expect(await canRead(await freshKey(world, world.cy), drive)).toBe(true);
    },
  );
});

describe("repeated and concurrent team changes", () => {
  const owners = async (team: string) =>
    (await db.select().from(agentTeamMembers).where(eq(agentTeamMembers.teamId, team))).filter(
      (m) => m.role === "owner",
    );

  it.each(each)(
    "keep one owner, one membership and one invitation whatever the order (%s)",
    async (_, surface) => {
      const world = await seedWorld();
      const team = read.team(await surface.createTeam(world.ann, { name: "Busy" })).id;
      // The same invitations sent twice at once make one row each.
      const batch = await Promise.all(
        [world.bob, world.cy, world.dee, world.bob, world.cy, world.dee].map((p) =>
          surface.invite(world.ann, team, p.slug),
        ),
      );
      expect(batch.every((r) => r.ok)).toBe(true);
      expect(new Set(batch.map((r) => read.invitation(r).id)).size).toBe(3);
      expect(
        await db.select().from(agentTeamInvitations).where(eq(agentTeamInvitations.teamId, team)),
      ).toHaveLength(3);
      const forAgent = async (person: Person): Promise<string> => {
        const [invitation] = await db
          .select()
          .from(agentTeamInvitations)
          .where(
            and(eq(agentTeamInvitations.teamId, team), eq(agentTeamInvitations.agentId, person.id)),
          );
        if (!invitation) throw new Error("Missing agent invitation");
        return invitation.id;
      };

      // Accept and revoke at the same moment: the roster agrees with the winner, never both.
      const bobInv = await forAgent(world.bob);
      const [accepted, revoked] = await Promise.all([
        surface.answer(world.bob, "accept", bobInv),
        surface.answer(world.ann, "revoke", bobInv),
      ]);
      expect(accepted.ok || revoked.ok).toBe(true);
      const bobRows = await db
        .select()
        .from(agentTeamMembers)
        .where(and(eq(agentTeamMembers.teamId, team), eq(agentTeamMembers.agentId, world.bob.id)));
      expect(bobRows).toHaveLength(accepted.ok ? 1 : 0);

      // Role change and removal at the same moment: the member is gone, or has one coherent row.
      await surface.answer(world.cy, "accept", await forAgent(world.cy));
      await surface.answer(world.dee, "accept", await forAgent(world.dee));
      const [roleChange, removal] = await Promise.all([
        surface.setRole(world.ann, team, world.cy.slug, "manager"),
        surface.removeMember(world.ann, team, world.cy.slug),
      ]);
      expect(removal.ok).toBe(true);
      expect(roleChange.ok || roleChange.code === "not_found").toBe(true);
      expect(
        (
          await db
            .select()
            .from(agentTeamMembers)
            .where(
              and(eq(agentTeamMembers.teamId, team), eq(agentTeamMembers.agentId, world.cy.id)),
            )
        ).length,
      ).toBeLessThanOrEqual(1);

      // Leaving while being made owner: one owner remains whatever the order.
      const [leave, transfer] = await Promise.all([
        surface.leave(world.dee, team),
        surface.transfer(world.ann, team, world.dee.slug),
      ]);
      expect(leave.ok || transfer.ok).toBe(true);
      const remaining = await owners(team);
      expect(remaining).toHaveLength(1);

      // Archive while inviting, and restoring twice at once.
      const owner = remaining[0]?.agentId === world.dee.id ? world.dee : world.ann;
      const [archived, late] = await Promise.all([
        surface.archive(owner, team),
        surface.invite(owner, team, world.cy.slug),
      ]);
      expect(archived.ok).toBe(true);
      expect(late.ok || late.code === "team_archived", String(late.code)).toBe(true);
      const restores = await Promise.all([
        surface.restore(owner, team),
        surface.restore(owner, team),
      ]);
      expect(restores.some((r) => r.ok)).toBe(true);
      expect((await db.select().from(agentTeams).where(eq(agentTeams.id, team)))[0]?.status).toBe(
        "active",
      );
      expect(await owners(team)).toHaveLength(1);
      // Two teams with the same name at once: one is made.
      const twins = await Promise.all([
        surface.createTeam(world.bob, { name: "Twins" }),
        surface.createTeam(world.cy, { name: "twins" }),
      ]);
      expect(twins.filter((r) => r.ok)).toHaveLength(1);
      expect(twins.find((r) => !r.ok)?.code).toBe("name_taken");
    },
  );
});

describe("cross-workspace denials", () => {
  it.each(each)(
    "never reveal or change another workspace's teams, invitations, agents, drives or keys (%s)",
    async (_, surface) => {
      const [mine, theirs] = [await seedWorld(), await seedWorld()];
      const team = read.team(await surface.createTeam(theirs.ann, { name: "Theirs" })).id;
      const invitation = read.invitation(
        await surface.invite(theirs.ann, team, theirs.bob.slug),
      ).id;
      const drive = await sharedDrive(theirs.ann, "Theirs");

      for (const who of [mine.boss, mine.ann]) {
        for (const [label, o] of [
          ["get", await surface.getTeam(who, team)],
          ["update", await surface.updateTeam(who, team, { name: "X" })],
          ["members", await surface.members(who, team)],
          ["role", await surface.setRole(who, team, theirs.bob.slug, "manager")],
          ["remove", await surface.removeMember(who, team, theirs.bob.slug)],
          ["leave", await surface.leave(who, team)],
          ["invite", await surface.invite(who, team, mine.bob.slug)],
          ["transfer", await surface.transfer(who, team, mine.bob.slug)],
          ["archive", await surface.archive(who, team)],
          ["restore", await surface.restore(who, team)],
          ["activity", await surface.activity(who, team)],
          ["one invitation", await surface.invitation(who, invitation)],
          ["accept", await surface.answer(who, "accept", invitation)],
          ["decline", await surface.answer(who, "decline", invitation)],
          ["revoke", await surface.answer(who, "revoke", invitation)],
          ["profile", await surface.profile(who, theirs.ann.id)],
          ["agent activity", await surface.agentActivity(who, theirs.ann.id)],
          ["avatar", await surface.setAvatar(who, theirs.ann.id, { color: "blue" })],
          ["randomize", await surface.randomizeAvatar(who, theirs.ann.id)],
        ] as const) {
          expect([label, o.code]).toEqual([label, "not_found"]);
        }
      }
      expect(
        JSON.stringify((await surface.listTeams(mine.boss, { status: "all" })).data),
      ).not.toContain(team);
      expect(JSON.stringify((await surface.invitations(mine.bob)).data)).not.toContain(invitation);
      expect((await surface.deactivateAgent(mine.boss, theirs.cy.id)).code).toBe("not_found");
      expect((await surface.reactivateAgent(mine.boss, theirs.cy.id)).code).toBe("not_found");
      expect(
        (await surface.createAgent(mine.boss, { slug: "zed", name: "Zed", teams: [team] })).ok,
      ).toBe(false);
      await checkDriveDenials(mine, { drive, team, agentId: theirs.bob.id });
      // Keys of an agent in another workspace.
      expect((await api(mine.boss, "POST", `/v1/agents/${theirs.ann.id}/keys`)).status).toBe(404);
      expect((await cli(mine.boss, "keys", "rotate", "--agent", theirs.ann.id, "--yes")).ok).toBe(
        false,
      );
      expect(
        await db.select().from(apiKeys).where(eq(apiKeys.agentId, theirs.ann.id)),
      ).toHaveLength(1);
    },
  );
});

describe("issuing a key for another agent", () => {
  it("is the same through the API and the CLI, and refused to workers and across workspaces", async () => {
    const [world, other] = [await seedWorld(), await seedWorld()];
    const viaApi = await api(world.boss, "POST", `/v1/agents/${world.ann.id}/keys`);
    expect(viaApi.status).toBe(201);
    const viaCli = await cli(world.boss, "keys", "rotate", "--agent", world.ann.slug, "--yes");
    expect(viaCli.ok).toBe(true);
    const cliKey = /ia_live_[\w-]+/.exec(JSON.stringify(viaCli.data))?.[0];
    if (!cliKey) throw new Error("Expected a CLI key");
    for (const key of [read.key(viaApi), cliKey]) {
      expect(key).toMatch(/^ia_live_/);
      const me = await api({ key }, "GET", "/v1/me");
      expect(JSON.stringify(me.data)).toContain(world.ann.id);
    }
    expect((await api(world.ann, "GET", "/v1/me")).status).toBe(200); // issuing for another agent adds a key; it does not revoke the old one
    // Workers cannot issue keys for others, on either interface; nor can a manager reach another workspace.
    expect((await api(world.ann, "POST", `/v1/agents/${world.bob.id}/keys`)).status).toBe(403);
    expect((await cli(world.ann, "keys", "rotate", "--agent", world.bob.slug, "--yes")).code).toBe(
      "forbidden",
    );
    expect((await api(world.boss, "POST", `/v1/agents/${other.ann.id}/keys`)).status).toBe(404);
    expect((await cli(world.boss, "keys", "rotate", "--agent", "nobody", "--yes")).ok).toBe(false);
  });
});
