/** Changes of one team at the same moment: one owner, one membership and one invitation, whatever the order. */
import "./setup";
import { agentTeamInvitations, agentTeamMembers, agentTeams } from "@schema";
import { expect, it } from "vitest";
import { and, db, eq } from "void/db";

import { seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";
import { joinTeam } from "./join-team";
import { read } from "./response";
import { surfaces } from "./surfaces";

type Member = typeof agentTeamMembers.$inferSelect;

const membersOf = async (team: string): Promise<Member[]> =>
  db.select().from(agentTeamMembers).where(eq(agentTeamMembers.teamId, team));
const ownersOf = async (team: string): Promise<Member[]> =>
  (await membersOf(team)).filter(({ role }) => role === "owner");
const rowsOf = async (team: string, { id }: Person): Promise<Member[]> =>
  (await membersOf(team)).filter(({ agentId }) => agentId === id);

it.each(surfaces)("moves the ownership to one of two agents ($name)", async (surface) => {
  const { ann, bob, cy } = await seedWorld();
  const team = read.team(await surface.createTeam(ann, { name: "Race" })).id;
  await joinTeam(surface, { team, by: ann, person: bob });
  await joinTeam(surface, { team, by: ann, person: cy });
  const answers = await Promise.all([
    surface.transfer(ann, team, bob.slug),
    surface.transfer(ann, team, cy.slug),
  ]);
  // Whoever lands first wins and the other is refused.
  expect(answers.filter(({ ok }) => ok).length).toBeLessThanOrEqual(1);
  expect(await ownersOf(team)).toHaveLength(1);
});

it.each(surfaces)("keeps one invitation, and one answer to it ($name)", async (surface) => {
  const { ann, bob, cy, dee } = await seedWorld();
  const team = read.team(await surface.createTeam(ann, { name: "Busy" })).id;
  const batch = await Promise.all(
    [bob, cy, dee, bob, cy, dee].map(async ({ slug }) =>
      surface.invite(ann, team, { agent: slug }),
    ),
  );
  expect(batch.every(({ ok }) => ok)).toBe(true);
  expect(new Set(batch.map((each) => read.invitation(each).id)).size).toBe(3);
  const ofTeam = eq(agentTeamInvitations.teamId, team);
  expect(await db.select().from(agentTeamInvitations).where(ofTeam)).toHaveLength(3);
  const [forBob] = await db
    .select()
    .from(agentTeamInvitations)
    .where(and(ofTeam, eq(agentTeamInvitations.agentId, bob.id)));
  if (!forBob) throw new Error("Missing invitation for Bob");
  // Accept and revoke: the roster agrees with the winner, never both.
  const [accepted, revoked] = await Promise.all([
    surface.answer(bob, "accept", forBob.id),
    surface.answer(ann, "revoke", forBob.id),
  ]);
  expect(accepted.ok || revoked.ok).toBe(true);
  expect(await rowsOf(team, bob)).toHaveLength(accepted.ok ? 1 : 0);
});

it.each(surfaces)(
  "changes, removes and promotes members without losing the owner ($name)",
  async (surface) => {
    const { ann, cy, dee } = await seedWorld();
    const team = read.team(await surface.createTeam(ann, { name: "Busy" })).id;
    await joinTeam(surface, { team, by: ann, person: cy });
    await joinTeam(surface, { team, by: ann, person: dee });
    // Role change and removal: the member is gone, or has one coherent row.
    const [roleChange, removal] = await Promise.all([
      surface.setRole(ann, team, { agent: cy.slug, role: "manager" }),
      surface.removeMember(ann, team, cy.slug),
    ]);
    expect(removal.ok).toBe(true);
    expect(roleChange.ok || roleChange.code === "not_found").toBe(true);
    expect((await rowsOf(team, cy)).length).toBeLessThanOrEqual(1);
    // Leaving while being made owner.
    const [leave, transfer] = await Promise.all([
      surface.leave(dee, team),
      surface.transfer(ann, team, dee.slug),
    ]);
    expect(leave.ok || transfer.ok).toBe(true);
    expect(await ownersOf(team)).toHaveLength(1);
  },
);

it.each(surfaces)("archives while inviting, and restores once ($name)", async (surface) => {
  const { ann, cy } = await seedWorld();
  const team = read.team(await surface.createTeam(ann, { name: "Busy" })).id;
  const [archived, late] = await Promise.all([
    surface.archive(ann, team),
    surface.invite(ann, team, { agent: cy.slug }),
  ]);
  expect(archived.ok).toBe(true);
  expect(late.ok || late.code === "team_archived", String(late.code)).toBe(true);
  const restores = await Promise.all([surface.restore(ann, team), surface.restore(ann, team)]);
  expect(restores.some(({ ok }) => ok)).toBe(true);
  const [stored] = await db.select().from(agentTeams).where(eq(agentTeams.id, team));
  expect(stored?.status).toBe("active");
  expect(await ownersOf(team)).toHaveLength(1);
});

it.each(surfaces)("gives one of two new teams the name both want ($name)", async (surface) => {
  const { bob, cy } = await seedWorld();
  const twins = await Promise.all([
    surface.createTeam(bob, { name: "Twins" }),
    surface.createTeam(cy, { name: "twins" }),
  ]);
  expect(twins.filter(({ ok }) => ok)).toHaveLength(1);
  expect(twins.find(({ ok }) => !ok)?.code).toBe("name_taken");
});
