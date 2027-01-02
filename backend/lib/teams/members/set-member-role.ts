import { agentTeamMembers } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblemError } from "../../api/problem";
import type { Caller } from "../caller";
import { memberRow } from "../member-row";
import { openCustomTeam } from "../open-custom-team";
import { recordTeam } from "../record-team";
import { requireActive } from "../require-active";
import { requireRole } from "../require-role";
import { teamError } from "../team-error";
import type { MemberRow } from "../team-row";
import { assignableRole } from "./assignable-role";
import type { MemberInfo } from "./member-info";
import { roster } from "./roster";

async function storeRole(
  caller: Caller,
  { teamId, agentId, role: from }: MemberRow,
  to: MemberRow["role"],
): Promise<void> {
  await atomic([
    db
      .update(agentTeamMembers)
      .set({ role: to })
      .where(
        and(
          eq(agentTeamMembers.teamId, teamId),
          eq(agentTeamMembers.agentId, agentId),
          eq(agentTeamMembers.role, from),
        ),
      ),
    ...recordTeam(caller, {
      teamId,
      action: "member_role_changed",
      subjectAgentId: agentId,
      detail: { from, to },
      at: new Date(),
    }),
  ]);
}

/** The Owner (and a workspace admin) changes a member between Manager and Member. */
export async function setMemberRole(
  caller: Caller,
  teamId: string,
  wanted: { agentId: string; role: string },
): Promise<MemberInfo> {
  const role = assignableRole(wanted.role);
  const { team, standing } = await openCustomTeam(caller, teamId);
  requireRole(standing, ["owner"], "Only the owner or a workspace admin can change roles");
  requireActive(team);
  const target = await memberRow(caller.workspaceId, teamId, wanted.agentId);
  if (!target) throw teamError.notMember();
  if (target.role === "owner") {
    throw new ApiProblemError(409, "owner_role_fixed", "The owner's role changes only by transfer");
  }
  if (target.role !== role) await storeRole(caller, target, role);
  const members = await roster(team);
  const member = members.find(({ agentId }) => agentId === wanted.agentId);
  if (!member) throw teamError.notMember();
  return member;
}
