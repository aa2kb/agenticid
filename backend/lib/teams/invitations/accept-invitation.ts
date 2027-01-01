import { agentTeamMembers } from "@schema";

import { db } from "@/server/database";

import type { Caller } from "../caller";
import { closeInvitation } from "./close-invitation";
import { closedProblem } from "./closed-problem";
import { getInvitation } from "./get-invitation";
import type { InvitationInfo } from "./invitation-info";
import { ownInvitation } from "./own-invitation";

/** Only the invitee answers. Accepting adds a Member, once, however often it is repeated. */
export async function acceptInvitation(caller: Caller, id: string): Promise<InvitationInfo> {
  const { row, info, team } = await ownInvitation(caller, id);
  if (info.status === "accepted") return info;
  if (info.status !== "pending") throw closedProblem(info.status);
  if (team.status !== "active") throw closedProblem("invalidated");
  const at = new Date();
  const { workspaceId } = caller;
  const { teamId, agentId } = row;
  const join = db
    .insert(agentTeamMembers)
    .values({ workspaceId, teamId, agentId, role: "member", createdAt: at })
    .onConflictDoNothing();
  await closeInvitation(caller, row, { status: "accepted", at, effects: [join] });
  return getInvitation(caller, id);
}
