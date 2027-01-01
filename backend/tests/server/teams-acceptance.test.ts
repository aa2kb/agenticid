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
  messages,
  workspaces,
} from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { and, db, eq } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { memoryStore, useStore } from "@/server/drive/store";
import { hashKey, newKeySecret, shownPrefix } from "@/server/keys/secret";

import { surfaces } from "../support/teams-surfaces";
import { api, cli, seedWorld } from "../support/teams-world";
import type { Outcome, Person, World } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

beforeEach(() => useStore(memoryStore()));

const each = surfaces.map((s) => [s.name, s] as const);
const slugs = (o: Outcome, key: string) => (o.data[key] as { slug: string }[]).map((x) => x.slug);
const canRead = async (who: { key: string }, drive: string) =>
  (await api(who, "GET", `/v1/drives/${drive}/nodes`)).status === 200;
const canWrite = async (who: { key: string }, drive: string) =>
  (
    await api(who, "POST", `/v1/drives/${drive}/folders`, {
      name: `f${Math.random().toString(36).slice(2, 8)}`,
    })
  ).status === 201;

/** A Shared Drive owned by `owner` with one file. */
async function sharedDrive(owner: Person, name = "Research") {
  const id = (await api(owner, "POST", "/v1/drives", { name })).data.drive.id as string;
  const { request } = await import("../support/app");
  await request(`/v1/drives/${id}/files?name=a.txt`, {
    bearer: owner.key,
    method: "POST",
    body: new TextEncoder().encode("hi"),
    headers: { "content-type": "application/octet-stream" },
  });
  return id;
}

/** A new key for an agent, issued by the manager key (the agent's other keys keep working). */
const freshKey = async (w: World, agent: Person): Promise<Person> => ({
  ...agent,
  key: (await api(w.boss, "POST", `/v1/agents/${agent.id}/keys`)).data.key as string,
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
    async (_, s) => {
      // A workspace just created (or made before teams existed): agents, but no team row yet.
      const w = await bareWorkspace();
      expect(
        await db.select().from(agentTeams).where(eq(agentTeams.workspaceId, w.workspaceId)),
      ).toHaveLength(0);

      const list = await s.listTeams(w.ann);
      expect(list.data.teams.map((t: { id: string }) => t.id)).toEqual([w.allAgents]);
      expect(list.data.teams[0]).toMatchObject({
        kind: "all_agents",
        default: true,
        automatic: true,
        memberCount: 5,
        role: "member",
      });
      expect(
        await db.select().from(agentTeams).where(eq(agentTeams.workspaceId, w.workspaceId)),
      ).toHaveLength(1);

      const eve = await s.createAgent(w.boss, { slug: "eve", name: "Eve" });
      expect(eve.ok).toBe(true);
      expect(slugs(await s.members(w.ann, w.allAgents), "members")).toContain("eve");
      expect(
        (await s.profile(w.boss, "eve")).data.teams.map((t: { name: string }) => t.name),
      ).toEqual(["All Agents"]);
      expect((await s.listTeams(w.ann)).data.teams[0].memberCount).toBe(6);
      // Nothing else exists yet: no invitations, no custom teams, an empty team feed.
      expect((await s.invitations(w.ann)).data.invitations).toEqual([]);
      expect(
        (await s.listTeams(w.ann, { mine: true })).data.teams.map((t: { id: string }) => t.id),
      ).toEqual([w.allAgents]);
      expect((await s.activity(w.boss, w.allAgents)).data.events).toEqual([]);
    },
  );
});

describe("a reactivated member", () => {
  it.each(each)(
    "comes back with the same role and team Drive access once it has a new key (%s)",
    async (_, s) => {
      const w = await seedWorld();
      const team = (await s.createTeam(w.ann, { name: "Research" })).data.team.id as string;
      for (const p of [w.bob, w.cy]) {
        await s.answer(p, "accept", (await s.invite(w.ann, team, p.slug)).data.invitation.id);
      }
      expect((await s.setRole(w.ann, team, w.cy.slug, "manager")).ok).toBe(true);
      const drive = await sharedDrive(w.ann);
      expect(
        (
          await api(w.ann, "PUT", `/v1/drives/${drive}/grants`, {
            subjectType: "team",
            subjectId: team,
            role: "viewer",
          })
        ).status,
      ).toBe(200);
      expect(await canRead(w.cy, drive)).toBe(true);

      expect((await s.deactivateAgent(w.boss, w.cy.id)).ok).toBe(true);
      expect((await api(w.cy, "GET", "/v1/me")).status).toBe(401); // keys revoked: the agent cannot act
      const away = (await s.members(w.ann, team)).data.members.find(
        (m: { slug: string }) => m.slug === "cy",
      );
      expect(away).toMatchObject({ status: "deactivated", role: "manager" }); // kept in the roster, flagged
      expect(slugs(await s.members(w.ann, w.allAgents), "members")).not.toContain("cy");

      expect((await s.reactivateAgent(w.boss, w.cy.id)).ok).toBe(true);
      expect((await api(w.cy, "GET", "/v1/me")).status).toBe(401); // the old key stays revoked
      const back = await freshKey(w, w.cy);
      expect((await api(back, "GET", "/v1/me")).status).toBe(200);
      expect(
        (await s.members(w.ann, team)).data.members.find((m: { slug: string }) => m.slug === "cy"),
      ).toMatchObject({ status: "active", role: "manager" });
      expect(slugs(await s.members(w.ann, w.allAgents), "members")).toContain("cy");
      expect(await canRead(back, drive)).toBe(true);
      // The manager role works again: it can invite.
      expect((await s.invite(back, team, w.dee.slug)).ok).toBe(true);
      expect(
        (await s.profile(w.boss, "cy")).data.teams.map((t: { name: string }) => t.name).sort(),
      ).toEqual(["All Agents", "Research"]);
    },
  );
});

describe("Cards pagination", () => {
  /** One team with `n` more agents, added straight to the database so a team holds more than a screenful. */
  async function bigTeam(w: World, n: number) {
    const team = (await api(w.ann, "POST", "/v1/teams", { name: "Big" })).data.team.id as string;
    const at = new Date();
    const rows = Array.from({ length: n }, (_, i) => ({
      id: `ag_${w.suffix}_m${String(i).padStart(2, "0")}`,
      workspaceId: w.workspaceId,
      slug: `m${String(i).padStart(2, "0")}`,
      displayName: `Member ${String(i).padStart(2, "0")}`,
      permissions: "" as const,
      createdAt: at,
    }));
    await db.insert(agents).values(rows);
    await db.insert(agentTeamMembers).values(
      rows.map((r) => ({
        workspaceId: w.workspaceId,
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
    async (_, s) => {
      const w = await seedWorld();
      const team = await bigTeam(w, 44); // 45 with the owner
      const everyone = slugs(await s.members(w.ann, team, { limit: 100 }), "members");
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
          const page = await s.members(w.ann, team, { limit: size, cursor });
          expect(page.ok, `${columns} columns`).toBe(true);
          expect(page.data.total).toBe(45);
          if (page.data.next) expect(page.data.members).toHaveLength(size);
          seen.push(...slugs(page, "members"));
          cursor = page.data.next ?? undefined;
          pages += 1;
        } while (cursor);
        expect(seen, `${columns} columns`).toEqual(everyone);
        expect(pages).toBe(Math.ceil(45 / size));
      }
      // The List view holds 25 a page; search totals the matches only; a bad cursor is refused.
      expect((await s.members(w.ann, team, { limit: 25 })).data.members).toHaveLength(25);
      const found = await s.members(w.ann, team, { q: "Member 1", limit: 10 });
      expect(found.data.total).toBe(10);
      expect(found.data.next).toBeNull();
      // A cursor is a position: a garbled one starts from the first page instead of failing.
      expect(
        slugs(await s.members(w.ann, team, { limit: 10, cursor: "nonsense" }), "members"),
      ).toEqual(everyone.slice(0, 10));
      // The agent directory pages the same way.
      const directory = await s.agents(w.boss, { team, limit: 10 });
      expect(directory.data.total).toBe(45);
      expect(directory.data.agents).toHaveLength(10);
    },
  );
});

describe("email and file events by permission", () => {
  it.each(each)(
    "show only what each viewer may see, and follow Drive access (%s)",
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
      await s.answer(w.bob, "accept", (await s.invite(w.ann, team, w.bob.slug)).data.invitation.id);
      const drive = await sharedDrive(w.ann);
      const { request } = await import("../support/app");
      const mine = (await api(w.ann, "GET", "/v1/drives")).data.drives.find(
        (d: { kind: string }) => d.kind === "private",
      ).id as string;
      await request(`/v1/drives/${mine}/files?name=secret.txt`, {
        bearer: w.ann.key,
        method: "POST",
        body: new TextEncoder().encode("hi"),
        headers: { "content-type": "application/octet-stream" },
      });

      const view = async (who: Person) => {
        const profile = await s.profile(who, "ann");
        const files = await s.agentActivity(who, "ann", { type: "file" });
        const email = await s.agentActivity(who, "ann", { type: "email" });
        return {
          can: profile.data.can,
          files: files.data.events.length,
          email: email.data.events.length,
        };
      };
      expect(await view(w.ann)).toMatchObject({
        files: 2,
        email: 1,
        can: { viewEmail: true, editAvatar: true },
      });
      expect(await view(w.boss)).toMatchObject({ files: 2, email: 1, can: { viewEmail: true } });
      // The same manager key after Admin removal retains its shared activity but loses private mail and files.
      await db.update(agents).set({ role: "agent" }).where(eq(agents.id, w.boss.id));
      expect(await view(w.boss)).toMatchObject({ files: 1, email: 0, can: { viewEmail: false } });
      // A teammate who is not on the Shared Drive sees neither mail nor files; sharing a team is not access.
      expect(await view(w.bob)).toMatchObject({
        files: 0,
        email: 0,
        can: { viewEmail: false, editAvatar: false },
      });
      expect((await s.event(w.bob, "ann", `email:msg_${w.suffix}`)).code).toBe("not_found");

      // Shared with the team: its members now see the Shared Drive's files, still no mail and no private file.
      await api(w.ann, "PUT", `/v1/drives/${drive}/grants`, {
        subjectType: "team",
        subjectId: team,
        role: "viewer",
      });
      expect(await view(w.bob)).toMatchObject({ files: 1, email: 0 });
      expect(await view(w.cy)).toMatchObject({ files: 0, email: 0 });
      const fileEvent = (await s.agentActivity(w.bob, "ann", { type: "file" })).data.events[0];
      expect(JSON.stringify(fileEvent)).not.toContain("secret.txt");
      expect((await s.event(w.bob, "ann", fileEvent.id)).ok).toBe(true);
      expect((await s.event(w.cy, "ann", fileEvent.id)).ok).toBe(false);
      // Shared with All Agents: everybody sees it, and revoking takes it away again.
      const all = (
        await api(w.ann, "PUT", `/v1/drives/${drive}/grants`, {
          subjectType: "team",
          subjectId: w.allAgents,
          role: "viewer",
        })
      ).data;
      expect(await view(w.cy)).toMatchObject({ files: 1, email: 0 });
      expect((await s.event(w.cy, "ann", fileEvent.id)).ok).toBe(true);
      await api(w.ann, "DELETE", `/v1/drives/${drive}/grants/${all.grant.id}`);
      expect(await view(w.cy)).toMatchObject({ files: 0, email: 0 });
      expect(await view(w.bob)).toMatchObject({ files: 1 }); // the team grant is independent
      expect((await s.event(w.cy, "ann", fileEvent.id)).ok).toBe(false);
    },
  );
});

describe("Shared Drive access: custom team, All Agents and direct grants", () => {
  type S = (typeof surfaces)[number];
  /** Grants as a person would make them: the same call through the API and through `agenticid drive grants`. */
  const grant = (
    s: S,
    who: Person,
    drive: string,
    subject: { team?: string; agent?: string },
    role: "viewer" | "editor",
  ) =>
    s.name === "api"
      ? api(
          who,
          "PUT",
          `/v1/drives/${drive}/grants`,
          subject.team
            ? { subjectType: "team", subjectId: subject.team, role }
            : { subjectType: "agent", subjectId: subject.agent, role },
        )
      : cli(
          who,
          "drive",
          "grants",
          "set",
          drive,
          ...(subject.team ? ["--team", subject.team] : ["--agent", subject.agent!]),
          "--role",
          role,
        );
  const revoke = async (s: S, who: Person, drive: string, subjectId: string) => {
    const id =
      (await api(who, "GET", `/v1/drives/${drive}/grants`)).data?.grants?.find(
        (g: { subject: { id: string } }) => g.subject.id === subjectId,
      )?.id ?? "gr_none";
    return s.name === "api"
      ? api(who, "DELETE", `/v1/drives/${drive}/grants/${id}`)
      : cli(who, "drive", "grants", "remove", drive, id);
  };

  it.each(each)(
    "gives the highest role, and removing one source leaves the others (%s)",
    async (_, s) => {
      const w = await seedWorld();
      const team = (await s.createTeam(w.ann, { name: "Research" })).data.team.id as string;
      await s.answer(w.bob, "accept", (await s.invite(w.ann, team, w.bob.slug)).data.invitation.id);
      const drive = await sharedDrive(w.ann);

      expect((await grant(s, w.ann, drive, { team }, "viewer")).ok).toBe(true);
      expect((await grant(s, w.ann, drive, { team: w.allAgents }, "viewer")).ok).toBe(true);
      expect((await grant(s, w.ann, drive, { agent: w.bob.id }, "editor")).ok).toBe(true);
      // Viewer through All Agents (cy, dee, boss); bob is viewer through two teams and editor directly: the highest wins.
      for (const p of [w.cy, w.dee, w.boss]) {
        expect([p.slug, await canRead(p, drive), await canWrite(p, drive)]).toEqual([
          p.slug,
          true,
          false,
        ]);
      }
      expect([await canRead(w.bob, drive), await canWrite(w.bob, drive)]).toEqual([true, true]);

      // Revoke the direct editor grant: bob keeps viewing through the team and All Agents, loses writing.
      expect((await revoke(s, w.ann, drive, w.bob.id)).ok).toBe(true);
      expect([await canRead(w.bob, drive), await canWrite(w.bob, drive)]).toEqual([true, false]);
      // Revoke All Agents: cy loses it, bob keeps it through the team.
      expect((await revoke(s, w.ann, drive, w.allAgents)).ok).toBe(true);
      expect(await canRead(w.cy, drive)).toBe(false);
      expect(await canRead(w.bob, drive)).toBe(true);
      // All Agents and a direct grant again, then leave the team: only the independent sources remain.
      await grant(s, w.ann, drive, { team: w.allAgents }, "viewer");
      await grant(s, w.ann, drive, { agent: w.bob.id }, "viewer");
      await s.removeMember(w.ann, team, w.bob.slug);
      expect(await canRead(w.bob, drive)).toBe(true);
      await revoke(s, w.ann, drive, w.allAgents);
      expect(await canRead(w.bob, drive)).toBe(true); // the direct grant alone
      await revoke(s, w.ann, drive, w.bob.id);
      expect(await canRead(w.bob, drive)).toBe(false);
      // Only the owner shares: the permission failures are the same on both interfaces.
      expect((await grant(s, w.bob, drive, { agent: w.cy.id }, "viewer")).ok).toBe(false);
      expect((await revoke(s, w.bob, drive, w.cy.id)).ok).toBe(false);
    },
  );

  it.each(each)(
    "lets a custom team be archived without touching All Agents, and a reactivated agent returns to its access (%s)",
    async (_, s) => {
      const w = await seedWorld();
      const team = (await s.createTeam(w.ann, { name: "Research" })).data.team.id as string;
      await s.answer(w.bob, "accept", (await s.invite(w.ann, team, w.bob.slug)).data.invitation.id);
      const drive = await sharedDrive(w.ann);
      await grant(s, w.ann, drive, { team }, "viewer");
      await grant(s, w.ann, drive, { team: w.allAgents }, "viewer");
      expect((await s.archive(w.ann, team)).ok).toBe(true);
      expect(await canRead(w.bob, drive)).toBe(true); // still through All Agents
      expect(await canRead(w.cy, drive)).toBe(true);
      await revoke(s, w.ann, drive, w.allAgents);
      expect(await canRead(w.bob, drive)).toBe(false); // the archived team gives nothing
      await s.restore(w.ann, team);
      expect(await canRead(w.bob, drive)).toBe(true);
      await grant(s, w.ann, drive, { team: w.allAgents }, "viewer");
      expect((await s.deactivateAgent(w.boss, w.cy.id)).ok).toBe(true);
      expect(await canRead(w.cy, drive)).toBe(false);
      await s.reactivateAgent(w.boss, w.cy.id);
      expect(await canRead(await freshKey(w, w.cy), drive)).toBe(true);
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
    async (_, s) => {
      const w = await seedWorld();
      const team = (await s.createTeam(w.ann, { name: "Busy" })).data.team.id as string;
      // The same invitations sent twice at once make one row each.
      const batch = await Promise.all(
        [w.bob, w.cy, w.dee, w.bob, w.cy, w.dee].map((p) => s.invite(w.ann, team, p.slug)),
      );
      expect(batch.every((r) => r.ok)).toBe(true);
      expect(new Set(batch.map((r) => r.data.invitation.id)).size).toBe(3);
      expect(
        await db.select().from(agentTeamInvitations).where(eq(agentTeamInvitations.teamId, team)),
      ).toHaveLength(3);
      const forAgent = async (p: Person) =>
        (
          await db
            .select()
            .from(agentTeamInvitations)
            .where(
              and(eq(agentTeamInvitations.teamId, team), eq(agentTeamInvitations.agentId, p.id)),
            )
        )[0]!.id;

      // Accept and revoke at the same moment: the roster agrees with the winner, never both.
      const bobInv = await forAgent(w.bob);
      const [accepted, revoked] = await Promise.all([
        s.answer(w.bob, "accept", bobInv),
        s.answer(w.ann, "revoke", bobInv),
      ]);
      expect(accepted.ok || revoked.ok).toBe(true);
      const bobRows = await db
        .select()
        .from(agentTeamMembers)
        .where(and(eq(agentTeamMembers.teamId, team), eq(agentTeamMembers.agentId, w.bob.id)));
      expect(bobRows).toHaveLength(accepted.ok ? 1 : 0);

      // Role change and removal at the same moment: the member is gone, or has one coherent row.
      await s.answer(w.cy, "accept", await forAgent(w.cy));
      await s.answer(w.dee, "accept", await forAgent(w.dee));
      const [roleChange, removal] = await Promise.all([
        s.setRole(w.ann, team, w.cy.slug, "manager"),
        s.removeMember(w.ann, team, w.cy.slug),
      ]);
      expect(removal.ok).toBe(true);
      expect(roleChange.ok || roleChange.code === "not_found").toBe(true);
      expect(
        (
          await db
            .select()
            .from(agentTeamMembers)
            .where(and(eq(agentTeamMembers.teamId, team), eq(agentTeamMembers.agentId, w.cy.id)))
        ).length,
      ).toBeLessThanOrEqual(1);

      // Leaving while being made owner: one owner remains whatever the order.
      const [leave, transfer] = await Promise.all([
        s.leave(w.dee, team),
        s.transfer(w.ann, team, w.dee.slug),
      ]);
      expect(leave.ok || transfer.ok).toBe(true);
      expect(await owners(team)).toHaveLength(1);

      // Archive while inviting, and restoring twice at once.
      const owner = (await owners(team))[0]!.agentId === w.dee.id ? w.dee : w.ann;
      const [archived, late] = await Promise.all([
        s.archive(owner, team),
        s.invite(owner, team, w.cy.slug),
      ]);
      expect(archived.ok).toBe(true);
      expect(late.ok || late.code === "team_archived", String(late.code)).toBe(true);
      const restores = await Promise.all([s.restore(owner, team), s.restore(owner, team)]);
      expect(restores.some((r) => r.ok)).toBe(true);
      expect((await db.select().from(agentTeams).where(eq(agentTeams.id, team)))[0]!.status).toBe(
        "active",
      );
      expect(await owners(team)).toHaveLength(1);
      // Two teams with the same name at once: one is made.
      const twins = await Promise.all([
        s.createTeam(w.bob, { name: "Twins" }),
        s.createTeam(w.cy, { name: "twins" }),
      ]);
      expect(twins.filter((r) => r.ok)).toHaveLength(1);
      expect(twins.find((r) => !r.ok)!.code).toBe("name_taken");
    },
  );
});

describe("cross-workspace denials", () => {
  it.each(each)(
    "never reveal or change another workspace's teams, invitations, agents, drives or keys (%s)",
    async (_, s) => {
      const [mine, theirs] = [await seedWorld(), await seedWorld()];
      const team = (await s.createTeam(theirs.ann, { name: "Theirs" })).data.team.id as string;
      const invitation = (await s.invite(theirs.ann, team, theirs.bob.slug)).data.invitation
        .id as string;
      const drive = await sharedDrive(theirs.ann, "Theirs");

      for (const who of [mine.boss, mine.ann]) {
        for (const [label, o] of [
          ["get", await s.getTeam(who, team)],
          ["update", await s.updateTeam(who, team, { name: "X" })],
          ["members", await s.members(who, team)],
          ["role", await s.setRole(who, team, theirs.bob.slug, "manager")],
          ["remove", await s.removeMember(who, team, theirs.bob.slug)],
          ["leave", await s.leave(who, team)],
          ["invite", await s.invite(who, team, mine.bob.slug)],
          ["transfer", await s.transfer(who, team, mine.bob.slug)],
          ["archive", await s.archive(who, team)],
          ["restore", await s.restore(who, team)],
          ["activity", await s.activity(who, team)],
          ["one invitation", await s.invitation(who, invitation)],
          ["accept", await s.answer(who, "accept", invitation)],
          ["decline", await s.answer(who, "decline", invitation)],
          ["revoke", await s.answer(who, "revoke", invitation)],
          ["profile", await s.profile(who, theirs.ann.id)],
          ["agent activity", await s.agentActivity(who, theirs.ann.id)],
          ["avatar", await s.setAvatar(who, theirs.ann.id, { color: "blue" })],
          ["randomize", await s.randomizeAvatar(who, theirs.ann.id)],
        ] as const) {
          expect([label, o.code]).toEqual([label, "not_found"]);
        }
      }
      expect(JSON.stringify((await s.listTeams(mine.boss, { status: "all" })).data)).not.toContain(
        team,
      );
      expect(JSON.stringify((await s.invitations(mine.bob)).data)).not.toContain(invitation);
      expect((await s.deactivateAgent(mine.boss, theirs.cy.id)).code).toBe("not_found");
      expect((await s.reactivateAgent(mine.boss, theirs.cy.id)).code).toBe("not_found");
      expect((await s.createAgent(mine.boss, { slug: "zed", name: "Zed", teams: [team] })).ok).toBe(
        false,
      );
      // Drives: not visible, not shareable with the other workspace's team or agents, not even by an admin.
      expect((await api(mine.boss, "GET", `/v1/drives/${drive}/nodes`)).status).toBe(404);
      expect(
        (
          await api(mine.ann, "PUT", `/v1/drives/${drive}/grants`, {
            subjectType: "team",
            subjectId: team,
            role: "viewer",
          })
        ).status,
      ).toBe(404);
      const own = await sharedDrive(mine.ann, "Mine");
      expect(
        (
          await api(mine.ann, "PUT", `/v1/drives/${own}/grants`, {
            subjectType: "team",
            subjectId: team,
            role: "viewer",
          })
        ).ok,
      ).toBe(false);
      expect(
        (
          await api(mine.ann, "PUT", `/v1/drives/${own}/grants`, {
            subjectType: "agent",
            subjectId: theirs.bob.id,
            role: "viewer",
          })
        ).ok,
      ).toBe(false);
      expect(
        JSON.stringify((await api(mine.ann, "GET", `/v1/drives/${own}/candidates`)).data),
      ).not.toContain("Theirs");
      // The CLI answers the same.
      expect((await cli(mine.boss, "drive", "ls", drive)).ok).toBe(false);
      expect(
        (
          await cli(
            mine.ann,
            "drive",
            "grants",
            "set",
            own,
            "--agent",
            theirs.bob.id,
            "--role",
            "viewer",
          )
        ).ok,
      ).toBe(false);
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
    const [w, other] = [await seedWorld(), await seedWorld()];
    const viaApi = await api(w.boss, "POST", `/v1/agents/${w.ann.id}/keys`);
    expect(viaApi.status).toBe(201);
    const viaCli = await cli(w.boss, "keys", "rotate", "--agent", w.ann.slug, "--yes");
    expect(viaCli.ok).toBe(true);
    const cliKey = /ia_live_[\w-]+/.exec(JSON.stringify(viaCli.data))?.[0] as string;
    for (const key of [viaApi.data.key as string, cliKey]) {
      expect(key).toMatch(/^ia_live_/);
      const me = await api({ key }, "GET", "/v1/me");
      expect(JSON.stringify(me.data)).toContain(w.ann.id);
    }
    expect((await api(w.ann, "GET", "/v1/me")).status).toBe(200); // issuing for another agent adds a key; it does not revoke the old one
    // Workers cannot issue keys for others, on either interface; nor can a manager reach another workspace.
    expect((await api(w.ann, "POST", `/v1/agents/${w.bob.id}/keys`)).status).toBe(403);
    expect((await cli(w.ann, "keys", "rotate", "--agent", w.bob.slug, "--yes")).code).toBe(
      "forbidden",
    );
    expect((await api(w.boss, "POST", `/v1/agents/${other.ann.id}/keys`)).status).toBe(404);
    expect((await cli(w.boss, "keys", "rotate", "--agent", "nobody", "--yes")).ok).toBe(false);
  });
});
