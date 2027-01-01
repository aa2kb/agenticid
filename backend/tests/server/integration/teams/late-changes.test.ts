/** What happens to a change that passed its checks a moment before another request closed what it works on. */
import "./setup";
import { agentTeamInvitations, agentTeams } from "@schema";
import { expect, it } from "vitest";
import { db, eq } from "void/db";

import type { Caller } from "@/server/teams/caller";
import { closeInvitation } from "@/server/teams/invitations/close-invitation";
import { storeInvitation } from "@/server/teams/invitations/store-invitation";

import { seedCrew } from "./seed-crew";
import type { Crew } from "./seed-crew";

const asOwner = ({ workspaceId, suffix, ann }: Crew): Caller => ({
  workspaceId,
  workspaceSlug: `${suffix}-co`,
  mailDomain: "mail.agenticid.cloud",
  agentId: ann.id,
  admin: false,
  readAll: false,
  actorType: "agent",
  actorId: ann.id,
});

const invitationsTo = async (team: string): Promise<(typeof agentTeamInvitations.$inferSelect)[]> =>
  db.select().from(agentTeamInvitations).where(eq(agentTeamInvitations.teamId, team));

it("keeps the first answer to an invitation, and refuses a different one", async () => {
  const crew = await seedCrew();
  const [pending] = await db
    .select()
    .from(agentTeamInvitations)
    .where(eq(agentTeamInvitations.id, crew.invitation));
  if (!pending) throw new Error("Missing invitation");
  const at = new Date();
  await closeInvitation(asOwner(crew), pending, { status: "revoked", at });
  const before = await invitationsTo(crew.team);
  // The same outcome a second time is fine; another one is refused. Neither changes what is stored.
  await closeInvitation(asOwner(crew), pending, { status: "revoked", at: new Date(0) });
  await expect(
    closeInvitation(asOwner(crew), pending, { status: "accepted", at }),
  ).rejects.toMatchObject({ status: 409, code: "invitation_closed" });
  expect(await invitationsTo(crew.team)).toEqual(before);
});

it("stores no invitation to a team that was archived in between", async () => {
  const crew = await seedCrew();
  const { dee, team } = crew;
  await db.update(agentTeams).set({ status: "archived" }).where(eq(agentTeams.id, team));
  const before = await invitationsTo(team);
  const late = { teamId: team, agentId: dee.id, message: "", replaces: undefined };
  await expect(storeInvitation(asOwner(crew), late)).rejects.toMatchObject({
    status: 409,
    code: "team_archived",
  });
  expect(await invitationsTo(team)).toEqual(before);
});
