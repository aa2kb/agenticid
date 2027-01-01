import { expect } from "vitest";

import { seedWorld } from "../../../support/teams-world";
import type { Outcome, World } from "../../../support/teams-world";
import { read } from "./response";
import type { Surface } from "./surface";
/** The fields that must be the same on both interfaces (ids and times differ). */
type Step = (label: string, result: Outcome) => Outcome;
type Scenario = { surface: Surface; world: World; step: Step };

/**
 * The whole life of a team (create, invite, accept, change role, transfer, remove, archive, restore) as the people
 * who would do it. Returns what each step did, so the API and the CLI can be compared line by line.
 */
export async function runLifecycle(surface: Surface): Promise<[string, string | null][]> {
  const world = await seedWorld();
  const log: [string, string | null][] = [];
  const step: Step = (label, result) => {
    log.push([label, result.ok ? "ok" : result.code]);
    return result;
  };
  const scenario = { surface, world, step };
  const team = await createResearch(scenario);
  await inviteMembers(scenario, team);
  await manageRoles(scenario, team);
  await transferAndArchive(scenario, team);
  await checkActivity(scenario, team);
  return log;
}

async function createResearch({ surface, world, step }: Scenario): Promise<string> {
  // An agent owns what it creates; an admin may name another agent as owner (a signed-in person must: see the console test).
  step("admin owns its own", await surface.createTeam(world.boss, { name: "Boss team" }));
  step(
    "admin names a stranger",
    await surface.createTeam(world.boss, { name: "Strange", owner: "nobody" }),
  );
  step(
    "agent names another owner",
    await surface.createTeam(world.cy, { name: "Mine for ann", owner: world.ann.slug }),
  );
  const made = step(
    "admin with owner",
    await surface.createTeam(world.boss, { name: "Research", owner: world.ann.slug }),
  );
  if (!made.ok) throw new Error(JSON.stringify(made.data));
  const created = read.team(made);
  const team = created.id;
  expect(created).toMatchObject({
    name: "Research",
    kind: "custom",
    status: "active",
    role: null,
    owner: { id: world.ann.id },
  });
  step("duplicate name", await surface.createTeam(world.ann, { name: "research" }));
  step("agent creates its own", await surface.createTeam(world.cy, { name: "Cy's team" }));

  return team;
}

async function inviteMembers({ surface, world, step }: Scenario, team: string): Promise<void> {
  // Invitations are pending, separate from membership, and a retry makes no duplicate.
  const first = step(
    "invite bob",
    await surface.invite(world.ann, team, { agent: world.bob.slug, message: "Join us" }),
  );
  const invitationId = read.invitation(first).id;
  const again = step(
    "invite bob again",
    await surface.invite(world.ann, team, { agent: world.bob.slug }),
  );
  expect(read.invitation(again).id).toBe(invitationId);
  step("invite the owner", await surface.invite(world.ann, team, { agent: world.ann.slug }));
  step("invite an unknown agent", await surface.invite(world.ann, team, { agent: "nobody" }));
  step("outsider invites", await surface.invite(world.dee, team, { agent: world.cy.slug }));
  const members = step("members before accept", await surface.members(world.ann, team));
  expect(read.members(members).map((m) => m.slug)).toEqual(["ann"]);
  const incoming = step("bob's incoming", await surface.invitations(world.bob));
  expect(read.invitations(incoming)).toHaveLength(1);
  expect(read.invitations(incoming)[0]).toMatchObject({
    id: invitationId,
    status: "pending",
    team: { name: "Research" },
  });
  step("cy cannot answer bob's invitation", await surface.answer(world.cy, "accept", invitationId));
  step("ann cannot accept for bob", await surface.answer(world.ann, "accept", invitationId));
  step("bob accepts", await surface.answer(world.bob, "accept", invitationId));
  step("bob accepts twice", await surface.answer(world.bob, "accept", invitationId));
  step("invite a member", await surface.invite(world.ann, team, { agent: world.bob.slug }));

  // Declined and revoked invitations grant nothing.
  const forCy = step("invite cy", await surface.invite(world.ann, team, { agent: world.cy.slug }));
  step("revoke cy's", await surface.answer(world.ann, "revoke", read.invitation(forCy).id));
  step(
    "cy accepts a revoked one",
    await surface.answer(world.cy, "accept", read.invitation(forCy).id),
  );
  const forDee = step(
    "invite dee",
    await surface.invite(world.ann, team, { agent: world.dee.slug }),
  );
  step("dee declines", await surface.answer(world.dee, "decline", read.invitation(forDee).id));
  step(
    "dee accepts a declined one",
    await surface.answer(world.dee, "accept", read.invitation(forDee).id),
  );
  const roster = step("members after answers", await surface.members(world.ann, team));
  expect(read.members(roster).map((member) => `${member.slug}:${member.role}`)).toEqual([
    "ann:owner",
    "bob:member",
  ]);
}

async function manageRoles({ surface, world, step }: Scenario, team: string): Promise<void> {
  // Roles: only the owner (or an admin) appoints Managers; a Manager cannot elevate or change ownership.
  step(
    "bob promotes himself",
    await surface.setRole(world.bob, team, { agent: world.bob.slug, role: "manager" }),
  );
  step(
    "role owner is invalid",
    await surface.setRole(world.ann, team, { agent: world.bob.slug, role: "owner" }),
  );
  step(
    "role unknown is invalid",
    await surface.setRole(world.ann, team, { agent: world.bob.slug, role: "boss" }),
  );
  step(
    "ann promotes bob",
    await surface.setRole(world.ann, team, { agent: world.bob.slug, role: "manager" }),
  );
  const viaManager = step(
    "manager invites dee",
    await surface.invite(world.bob, team, { agent: world.dee.slug }),
  );
  step("dee accepts", await surface.answer(world.dee, "accept", read.invitation(viaManager).id));
  step(
    "manager appoints a manager",
    await surface.setRole(world.bob, team, { agent: world.dee.slug, role: "manager" }),
  );
  step(
    "manager changes the owner's role",
    await surface.setRole(world.bob, team, { agent: world.ann.slug, role: "member" }),
  );
  step("manager transfers", await surface.transfer(world.bob, team, world.bob.slug));
  step("manager archives", await surface.archive(world.bob, team));
  step(
    "manager edits details",
    await surface.updateTeam(world.bob, team, { description: "Market and user research" }),
  );
  step("member edits details", await surface.updateTeam(world.dee, team, { name: "Hijacked" }));
  step("manager removes a member", await surface.removeMember(world.bob, team, world.dee.slug));
  step("dee is no longer inside", await surface.getTeam(world.dee, team));
}

async function transferAndArchive({ surface, world, step }: Scenario, team: string): Promise<void> {
  // The owner cannot walk away; transfer demotes the old owner and there is always exactly one owner.
  step("owner leaves", await surface.leave(world.ann, team));
  step("owner is removed", await surface.removeMember(world.bob, team, world.ann.slug));
  step("transfer to a stranger", await surface.transfer(world.ann, team, "nobody"));
  step("transfer to self", await surface.transfer(world.ann, team, world.ann.slug));
  step("non-owner transfers", await surface.transfer(world.bob, team, world.cy.slug));
  const moved = step(
    "ann transfers to bob",
    await surface.transfer(world.ann, team, world.bob.slug),
  );
  expect(read.team(moved).owner.id).toBe(world.bob.id);
  const afterMove = step("members after transfer", await surface.members(world.bob, team));
  expect(
    read
      .members(afterMove)
      .map((member) => `${member.slug}:${member.role}`)
      .toSorted(),
  ).toEqual(["ann:member", "bob:owner"]);
  step("former owner archives", await surface.archive(world.ann, team));
  step(
    "former owner changes roles",
    await surface.setRole(world.ann, team, { agent: world.bob.slug, role: "member" }),
  );
  step("former owner leaves", await surface.leave(world.ann, team));

  // Archive suspends, restore brings it back.
  step("archive", await surface.archive(world.bob, team));
  step("archive twice", await surface.archive(world.bob, team));
  step("invite while archived", await surface.invite(world.bob, team, { agent: world.cy.slug }));
  step("edit while archived", await surface.updateTeam(world.bob, team, { name: "Nope" }));
  const archived = step(
    "archived listed",
    await surface.listTeams(world.boss, { status: "archived" }),
  );
  expect(read.teams(archived).map((t) => t.id)).toEqual([team]);
  step("restore by member", await surface.restore(world.cy, team));
  const restored = step("restore", await surface.restore(world.bob, team));
  expect(read.team(restored).status).toBe("active");
  step("restore active", await surface.restore(world.bob, team));
}

async function checkActivity({ surface, world, step }: Scenario, team: string): Promise<void> {
  // The activity says who did what.
  const feed = step("activity", await surface.activity(world.boss, team));
  const actions = read.events(feed).map((e) => e.action);
  for (const action of [
    "created",
    "member_invited",
    "invitation_accepted",
    "member_role_changed",
    "ownership_transferred",
    "archived",
    "restored",
  ]) {
    expect(actions, action).toContain(action);
  }
  step("activity by outsider", await surface.activity(world.dee, team));
  step("activity by member", await surface.activity(world.ann, team));
  const filtered = step(
    "activity filtered",
    await surface.activity(world.boss, team, { action: "archived", limit: 1 }),
  );
  expect(read.events(filtered)).toHaveLength(1);
  step("bad cursor", await surface.activity(world.boss, team, { cursor: "nonsense" }));
}
