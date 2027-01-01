/** What those who may manage a team still cannot do: an archived team, an impossible change, a closed invitation. */
import "./setup";
import { agents, agentTeamInvitations, agentTeams } from "@schema";
import { expect, it } from "vitest";
import { db, eq } from "void/db";

import { TEAM_LIMIT } from "@/lib/teams/rules";

import { refusalOf, refusalsOf } from "./refusals-of";
import type { Request } from "./refusals-of";
import { seedCrew } from "./seed-crew";
import { viaApi } from "./via-api";

const ARCHIVED = "409 team_archived: This team is archived. Restore it first";

it("refuses every change to an archived team, after the question who may ask", async () => {
  const crew = await seedCrew();
  await viaApi.archive(crew.ann, crew.team);
  const requests: Record<string, Request> = {
    edit: ["PATCH /teams/:team", { description: "New" }],
    invite: ["POST /teams/:team/invitations", { agentId: "nobody" }],
    remove: ["DELETE /teams/:team/members/cy"],
    role: ["PATCH /teams/:team/members/cy", { role: "manager" }],
    transfer: ["POST /teams/:team/transfer", { agentId: "nobody" }],
  };
  const owner = await refusalsOf(crew, crew.ann, requests);
  expect(new Set(Object.values(owner))).toEqual(new Set([ARCHIVED]));
  expect(await refusalOf(crew, crew.bob, ["POST /teams/:team/leave"])).toBe(ARCHIVED);
  const member = await refusalsOf(crew, crew.cy, requests);
  expect(Object.values(member).every((answer) => answer.startsWith("403 forbidden"))).toBe(true);
});

it("explains a change of members that cannot be made", async () => {
  const crew = await seedCrew();
  const notFound = "404 not_found: Not found";
  const requests: Record<string, Request> = {
    "role of a stranger": ["PATCH /teams/:team/members/dee", { role: "manager" }],
    "role of the owner": ["PATCH /teams/:team/members/ann", { role: "member" }],
    "remove a stranger": ["DELETE /teams/:team/members/dee"],
    "remove the owner": ["DELETE /teams/:team/members/ann"],
    "transfer to the owner": ["POST /teams/:team/transfer", { agentId: "ann" }],
    "leave without being inside": ["POST /teams/:team/leave"],
  };
  expect(await refusalsOf(crew, crew.boss, requests)).toEqual({
    "role of a stranger": notFound,
    "role of the owner": "409 owner_role_fixed: The owner's role changes only by transfer",
    "remove a stranger": notFound,
    "remove the owner":
      "409 owner_cannot_leave: A team always has an owner. Transfer ownership first",
    "transfer to the owner": "409 already_owner: That agent already owns this team",
    "leave without being inside": notFound,
  });
});

it("refuses an invitation with a message that is too long or has control characters", async () => {
  const crew = await seedCrew();
  const { ann, boss } = crew;
  const invite = (message: string): Request => [
    "POST /teams/:team/invitations",
    { agentId: "boss", message },
  ];
  expect(await refusalOf(crew, ann, invite("Bell \u{7}"))).toBe(
    "400 invalid_request: message: At most 280 characters, no control characters",
  );
  expect(await refusalOf(crew, ann, invite("x".repeat(300)))).toMatch(/^400 invalid_request: /);
  expect(await refusalOf(crew, boss, invite("Two\nlines"))).toBe("ok");
});

it("refuses a team nobody may create, and one more than the workspace can have", async () => {
  const crew = await seedCrew();
  const { ann, cy, workspaceId } = crew;
  const create: Request = ["POST /teams", { name: "Another" }];
  await db.update(agents).set({ canCreateTeams: false }).where(eq(agents.id, cy.id));
  expect(await refusalOf(crew, cy, create)).toBe("403 forbidden: This agent may not create teams");
  const at = new Date();
  const rows = Array.from({ length: TEAM_LIMIT - 1 }, (_, index) => ({
    id: `${crew.team}_${index}`,
    workspaceId,
    name: `Team ${index}`,
    nameKey: `team ${index}`,
    createdAt: at,
    updatedAt: at,
  }));
  await db.insert(agentTeams).values(rows);
  expect(await refusalOf(crew, ann, create)).toBe(
    "409 team_limit: A workspace can have 100 teams, archived ones included",
  );
});

it("keeps team names unique, the automatic team's included", async () => {
  const crew = await seedCrew();
  const { ann } = crew;
  await viaApi.createTeam(ann, { name: "Ops" });
  const taken = "409 name_taken: A team with that name already exists in this workspace";
  const requests: Record<string, Request> = {
    "create a second All Agents": ["POST /teams", { name: "all agents" }],
    "become All Agents": ["PATCH /teams/:team", { name: "ALL AGENTS" }],
    "create a second Ops": ["POST /teams", { name: "OPS" }],
    "become Ops": ["PATCH /teams/:team", { name: "ops" }],
  };
  const answers = await refusalsOf(crew, ann, requests);
  expect(new Set(Object.values(answers))).toEqual(new Set([taken]));
});

it("says why a closed invitation cannot be answered or revoked", async () => {
  const crew = await seedCrew();
  const { ann, dee, team, invitation } = crew;
  const accept: Request = ["POST /invitations/:invitation/accept"];
  // The team went away while the invitation was still open.
  await db.update(agentTeams).set({ status: "archived" }).where(eq(agentTeams.id, team));
  expect(await refusalOf(crew, dee, accept)).toBe(
    "409 invitation_closed: This invitation is already invalidated",
  );
  await db.update(agentTeams).set({ status: "active" }).where(eq(agentTeams.id, team));
  expect(await refusalOf(crew, dee, accept)).toBe("ok");
  const closed = "409 invitation_closed: This invitation is already accepted";
  expect(await refusalOf(crew, dee, ["POST /invitations/:invitation/decline"])).toBe(closed);
  expect(await refusalOf(crew, ann, ["POST /invitations/:invitation/revoke"])).toBe(closed);
  const [row] = await db
    .select()
    .from(agentTeamInvitations)
    .where(eq(agentTeamInvitations.id, invitation));
  expect(row?.status).toBe("accepted");
});

it("refuses an activity filter that is no date and a cursor from another list", async () => {
  const crew = await seedCrew();
  const requests: Record<string, Request> = {
    since: ["GET /teams/:team/activity?since=yesterday"],
    until: ["GET /teams/:team/activity?until=soon"],
    cursor: ["GET /teams/:team/activity?cursor=nonsense"],
  };
  const date = "Use an ISO date, such as 2026-12-01 or 2026-12-01T09:00:00Z";
  expect(await refusalsOf(crew, crew.ann, requests)).toEqual({
    since: `400 invalid_request: since: ${date}`,
    until: `400 invalid_request: until: ${date}`,
    cursor: "400 invalid_request: cursor: Not a cursor from this list",
  });
});
