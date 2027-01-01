/** What happens to teams when an agent is deactivated, comes back, or is new in a new workspace. */
import "./setup";
import { agentTeams } from "@schema";
import { expect, it } from "vitest";
import { db, eq } from "void/db";

import { newWorld } from "../../../support/new-world";
import { api, seedWorld } from "../../../support/teams-world";
import { driveGrants } from "./drive-grants";
import { driveReach } from "./drive-reach";
import { freshKey } from "./fresh-key";
import { joinTeam } from "./join-team";
import { read } from "./response";
import { sharedDrive } from "./shared-drive";
import { slugsOf } from "./slugs-of";
import { surfaces } from "./surfaces";

it.each(surfaces)("keeps an owner active while a team needs it ($name)", async (surface) => {
  const { ann, bob, boss, cy } = await seedWorld();
  const team = read.team(await surface.createTeam(ann, { name: "Research" })).id;
  const blocked = await surface.deactivateAgent(boss, ann.id);
  expect(blocked.code).toBe("owns_teams");
  expect(JSON.stringify(blocked.data)).toContain("Research");
  // An admin assigns a replacement.
  expect((await surface.transfer(boss, team, bob.slug)).ok).toBe(true);
  expect((await surface.deactivateAgent(boss, ann.id)).ok).toBe(true);
  // An archived team does not block it; the owner can be anyone again after restore only through an admin.
  const other = read.team(await surface.createTeam(cy, { name: "Cy" })).id;
  expect((await surface.archive(cy, other)).ok).toBe(true);
  expect((await surface.deactivateAgent(boss, cy.id)).ok).toBe(true);
  expect((await surface.restore(boss, other)).code).toBe("owner_inactive");
  expect((await surface.restore(boss, other, bob.slug)).ok).toBe(true);
  expect(read.team(await surface.getTeam(bob, other)).owner.id).toBe(bob.id);
});

it.each(surfaces)(
  "gives a new workspace All Agents on first use, with each new agent at once ($name)",
  async (surface) => {
    // A workspace just created (or made before teams existed): agents, but no team row yet.
    const { workspaceId, allAgents, ann, boss } = await newWorld();
    const ofWorkspace = eq(agentTeams.workspaceId, workspaceId);
    expect(await db.select().from(agentTeams).where(ofWorkspace)).toHaveLength(0);
    const list = read.teams(await surface.listTeams(ann));
    expect(list.map(({ id }) => id)).toEqual([allAgents]);
    const expected = { kind: "all_agents", default: true, automatic: true, role: "member" };
    expect(list[0]).toMatchObject({ ...expected, memberCount: 5 });
    expect(await db.select().from(agentTeams).where(ofWorkspace)).toHaveLength(1);

    expect((await surface.createAgent(boss, { slug: "eve", name: "Eve" })).ok).toBe(true);
    expect(slugsOf(await surface.members(ann, allAgents))).toContain("eve");
    const memberships = read.memberships(await surface.profile(boss, "eve"));
    expect(memberships.map(({ name }) => name)).toEqual(["All Agents"]);
    expect(read.teams(await surface.listTeams(ann))[0]?.memberCount).toBe(6);
    // Nothing else exists yet: no invitations, no custom teams, an empty team feed.
    expect(read.invitations(await surface.invitations(ann))).toEqual([]);
    const mine = read.teams(await surface.listTeams(ann, { mine: true }));
    expect(mine.map(({ id }) => id)).toEqual([allAgents]);
    expect(read.events(await surface.activity(boss, allAgents))).toEqual([]);
  },
);

it.each(surfaces)(
  "brings a reactivated member back with its role and its drives, once it has a new key ($name)",
  async (surface) => {
    const world = await seedWorld();
    const { allAgents, ann, bob, boss, cy, dee } = world;
    const team = read.team(await surface.createTeam(ann, { name: "Research" })).id;
    await joinTeam(surface, { team, by: ann, person: bob });
    await joinTeam(surface, { team, by: ann, person: cy });
    expect((await surface.setRole(ann, team, { agent: cy.slug, role: "manager" })).ok).toBe(true);
    const drive = await sharedDrive(ann);
    expect((await driveGrants(surface, drive).grant(ann, { team }, "viewer")).ok).toBe(true);
    expect(await driveReach(cy, drive)).toBe("read");
    const inTeam = async (): Promise<unknown> =>
      read.members(await surface.members(ann, team)).find(({ slug }) => slug === "cy");

    expect((await surface.deactivateAgent(boss, cy.id)).ok).toBe(true);
    expect((await api(cy, "GET", "/v1/me")).status).toBe(401); // its keys are revoked
    expect(await inTeam()).toMatchObject({ status: "deactivated", role: "manager" });
    expect(slugsOf(await surface.members(ann, allAgents))).not.toContain("cy");

    expect((await surface.reactivateAgent(boss, cy.id)).ok).toBe(true);
    expect((await api(cy, "GET", "/v1/me")).status).toBe(401); // the old key stays revoked
    const back = await freshKey(world, cy);
    expect((await api(back, "GET", "/v1/me")).status).toBe(200);
    expect(await inTeam()).toMatchObject({ status: "active", role: "manager" });
    expect(slugsOf(await surface.members(ann, allAgents))).toContain("cy");
    expect(await driveReach(back, drive)).toBe("read");
    // The manager role works again: it can invite.
    expect((await surface.invite(back, team, { agent: dee.slug })).ok).toBe(true);
    const names = read.memberships(await surface.profile(boss, "cy")).map(({ name }) => name);
    expect(names.toSorted()).toEqual(["All Agents", "Research"]);
  },
);

it.each(surfaces)("starts from nothing in a fresh workspace ($name)", async (surface) => {
  const { allAgents, ann, bob, boss } = await seedWorld();
  const teams = read.teams(await surface.listTeams(boss));
  expect(teams.map(({ id }) => id)).toEqual([allAgents]);
  expect(read.invitations(await surface.invitations(ann))).toEqual([]);
  const team = read.team(await surface.createTeam(ann, { name: "Empty" })).id;
  expect(read.members(await surface.members(ann, team))).toHaveLength(1);
  expect(read.events(await surface.agentActivity(bob, "bob", { type: "email" }))).toEqual([]);
  expect(read.teams(await surface.listTeams(ann, { q: "zzz" }))).toEqual([]);
});
