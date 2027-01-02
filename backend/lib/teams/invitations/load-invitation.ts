import { agentTeamInvitations, agentTeams } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../../api/not-found";
import type { Caller } from "../caller";
import type { Standing } from "../standing";
import { standingIn } from "../standing-in";
import type { TeamRow } from "../team-row";
import { describeInvitations } from "./describe-invitations";
import type { InvitationInfo, InvitationRow } from "./invitation-info";

export type LoadedInvitation = {
  row: InvitationRow;
  info: InvitationInfo;
  team: TeamRow;
  standing: Standing;
};

/** The invitee, the team's leads and workspace admins know it exists; everyone else gets the same 404. */
function maySee(caller: Caller, row: InvitationRow, { role }: Standing): boolean {
  if (caller.admin || caller.readAll || caller.agentId === row.agentId) return true;
  return role === "owner" || role === "manager";
}

/** An invitation with its team and the caller's standing there; 404 when it does not exist or they may not see it. */
export async function loadInvitation(caller: Caller, id: string): Promise<LoadedInvitation> {
  const [row] = await db
    .select()
    .from(agentTeamInvitations)
    .where(
      and(
        eq(agentTeamInvitations.workspaceId, caller.workspaceId),
        eq(agentTeamInvitations.id, id),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  const [info] = await describeInvitations(caller, [row]);
  const [team] = await db.select().from(agentTeams).where(eq(agentTeams.id, row.teamId)).limit(1);
  if (!info || !team) throw notFound();
  const standing = await standingIn(caller, team);
  if (!maySee(caller, row, standing)) throw notFound();
  return { row, info, team, standing };
}
