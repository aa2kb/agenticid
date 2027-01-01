import { agentTeamMembers } from "@schema";
import { eq } from "void/db";

import type { Caller } from "../caller";
import { memberRow } from "../member-row";
import { openCustomTeam } from "../open-custom-team";
import { requireActive } from "../require-active";
import { teamError } from "../team-error";
import { dropMember } from "./drop-member";

/** A Member or Manager leaves. The Owner must transfer the team first. */
export async function leaveTeam(caller: Caller, teamId: string): Promise<void> {
  const { team } = await openCustomTeam(caller, teamId);
  if (!caller.agentId) throw teamError.forbidden("Only an agent can leave a team");
  requireActive(team);
  const member = await memberRow(caller.workspaceId, teamId, caller.agentId);
  if (!member) throw teamError.notMember();
  if (member.role === "owner") throw teamError.ownerStays();
  const only = eq(agentTeamMembers.role, member.role);
  await dropMember(caller, { member, action: "member_left", only });
}
