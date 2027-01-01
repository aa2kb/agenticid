import { agentTeamMembers } from "@schema";
import { eq, ne } from "void/db";

import type { Caller } from "../caller";
import { memberRow } from "../member-row";
import { openCustomTeam } from "../open-custom-team";
import { requireActive } from "../require-active";
import { requireRole } from "../require-role";
import { teamError } from "../team-error";
import { dropMember } from "./drop-member";

/** The Owner removes anyone but themselves; a Manager removes Members only. The Owner is never removed: transfer first. */
export async function removeMember(caller: Caller, teamId: string, agentId: string): Promise<void> {
  const { team, standing } = await openCustomTeam(caller, teamId);
  requireRole(
    standing,
    ["owner", "manager"],
    "Only the owner, a manager or a workspace admin can remove members",
  );
  requireActive(team);
  const member = await memberRow(caller.workspaceId, teamId, agentId);
  if (!member) throw teamError.notMember();
  if (member.role === "owner") throw teamError.ownerStays();
  const leads = standing.admin || standing.role === "owner";
  if (!leads && (member.role !== "member" || agentId === caller.agentId)) {
    throw teamError.forbidden("A manager can remove members, not managers");
  }
  const only = leads ? ne(agentTeamMembers.role, "owner") : eq(agentTeamMembers.role, "member");
  await dropMember(caller, { member, action: "member_removed", only });
}
