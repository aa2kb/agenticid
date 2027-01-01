/** Who may do what in a team: every operation as each role, with the exact refusal, which changes nothing. */
import "./setup";
import { agentTeamInvitations, agentTeamMembers, agentTeams, teamEvents } from "@schema";
import { expect, it } from "vitest";
import { db, eq } from "void/db";

import { refusalOf, refusalsOf } from "./refusals-of";
import type { Request } from "./refusals-of";
import { seedCrew } from "./seed-crew";
import { viaApi } from "./via-api";

const MANAGED: Record<string, Request> = {
  edit: ["PATCH /teams/:team", { name: "Hijacked" }],
  invite: ["POST /teams/:team/invitations", { agentId: "dee" }],
  "remove a member": ["DELETE /teams/:team/members/bob"],
  "see its invitations": ["GET /invitations?teamId=:team"],
  "read its activity": ["GET /teams/:team/activity"],
};
const LED: Record<string, Request> = {
  "change a role": ["PATCH /teams/:team/members/cy", { role: "manager" }],
  transfer: ["POST /teams/:team/transfer", { agentId: "cy" }],
  archive: ["POST /teams/:team/archive"],
};
const ONLY_LEADS = "403 forbidden: Only the owner, a manager or a workspace admin can";
const ONLY_OWNER = "403 forbidden: Only the owner or a workspace admin can";
const LED_REFUSED = {
  "change a role": `${ONLY_OWNER} change roles`,
  transfer: `${ONLY_OWNER} transfer this team`,
  archive: `${ONLY_OWNER} archive this team`,
};

/** Everything stored about the team, to prove that a refusal changed none of it. */
async function stored(team: string): Promise<unknown[]> {
  return [
    await db.select().from(agentTeams).where(eq(agentTeams.id, team)),
    await db.select().from(agentTeamMembers).where(eq(agentTeamMembers.teamId, team)),
    await db.select().from(agentTeamInvitations).where(eq(agentTeamInvitations.teamId, team)),
    await db.select().from(teamEvents).where(eq(teamEvents.teamId, team)),
  ];
}

it("lets a member look at the team, but change, invite and supervise nothing", async () => {
  const crew = await seedCrew();
  const before = await stored(crew.team);
  expect(await refusalsOf(crew, crew.cy, { ...MANAGED, ...LED })).toEqual({
    edit: `${ONLY_LEADS} edit this team`,
    invite: `${ONLY_LEADS} invite`,
    "remove a member": `${ONLY_LEADS} remove members`,
    "see its invitations": `${ONLY_LEADS} see a team's invitations`,
    "read its activity": `${ONLY_LEADS} read a team's activity`,
    ...LED_REFUSED,
  });
  expect(await refusalOf(crew, crew.cy, ["GET /teams/:team"])).toBe("ok");
  expect(await stored(crew.team)).toEqual(before);
});

it("lets a manager run the team, but not its roles, its ownership or its other managers", async () => {
  const crew = await seedCrew();
  const { ann, bob, cy, team } = crew;
  await viaApi.setRole(ann, team, { agent: cy.slug, role: "manager" });
  const before = await stored(team);
  const notManagers = "403 forbidden: A manager can remove members, not managers";
  const requests: Record<string, Request> = {
    ...LED,
    "remove a manager": ["DELETE /teams/:team/members/cy"],
    "remove themselves": ["DELETE /teams/:team/members/bob"],
  };
  expect(await refusalsOf(crew, bob, requests)).toEqual({
    ...LED_REFUSED,
    "remove a manager": notManagers,
    "remove themselves": notManagers,
  });
  expect(await stored(team)).toEqual(before);
  await viaApi.setRole(ann, team, { agent: cy.slug, role: "member" });
  expect(await refusalOf(crew, bob, ["DELETE /teams/:team/members/cy"])).toBe("ok");
});

it("does not tell an outsider that the team or an invitation to it exists", async () => {
  const crew = await seedCrew();
  const { boss, cy, dee, team } = crew;
  const before = await stored(team);
  const requests: Record<string, Request> = {
    ...MANAGED,
    ...LED,
    open: ["GET /teams/:team"],
    members: ["GET /teams/:team/members"],
    leave: ["POST /teams/:team/leave"],
    restore: ["POST /teams/:team/restore", {}],
  };
  const answers = await refusalsOf(crew, dee, requests);
  expect(new Set(Object.values(answers))).toEqual(new Set(["404 not_found: Not found"]));
  expect(await refusalOf(crew, dee, ["GET /invitations/:invitation"])).toBe("ok");
  const others: Record<string, Request> = {
    open: ["GET /invitations/:invitation"],
    accept: ["POST /invitations/:invitation/accept"],
    decline: ["POST /invitations/:invitation/decline"],
    revoke: ["POST /invitations/:invitation/revoke"],
  };
  const invitation = await refusalsOf(crew, cy, others);
  expect(new Set(Object.values(invitation))).toEqual(new Set(["404 not_found: Not found"]));
  expect(await stored(team)).toEqual(before);
  expect(await refusalOf(crew, boss, ["GET /teams/:team"])).toBe("ok");
});

it("keeps the whole list of invitations for admins, and revoking for the team's leads", async () => {
  const crew = await seedCrew();
  const { ann, boss, dee } = crew;
  const everything: Request = ["GET /invitations?direction=all"];
  expect(await refusalOf(crew, ann, everything)).toBe(
    "403 forbidden: Only a workspace admin can list every invitation",
  );
  expect(await refusalOf(crew, boss, everything)).toBe("ok");
  const revoke: Request = ["POST /invitations/:invitation/revoke"];
  expect(await refusalOf(crew, dee, revoke)).toBe(`${ONLY_LEADS} revoke an invitation`);
  expect(await refusalOf(crew, crew.bob, revoke)).toBe("ok");
});

it("lets only the owner bring an archived team back, and only an admin give it a new owner", async () => {
  const crew = await seedCrew();
  const { ann, bob, boss, cy, team } = crew;
  await viaApi.archive(ann, team);
  const before = await stored(team);
  const restore: Request = ["POST /teams/:team/restore", {}];
  const forBob: Request = ["POST /teams/:team/restore", { ownerId: "bob" }];
  for (const person of [bob, cy]) {
    expect(await refusalOf(crew, person, restore)).toBe(`${ONLY_OWNER} restore this team`);
  }
  expect(await refusalOf(crew, ann, forBob)).toBe(
    "403 forbidden: Only a workspace admin can choose a new owner while restoring",
  );
  expect(await stored(team)).toEqual(before);
  expect(await refusalOf(crew, boss, forBob)).toBe("ok");
});
