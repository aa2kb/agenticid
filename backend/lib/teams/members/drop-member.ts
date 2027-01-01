import { agentTeamMembers } from "@schema";
import { and, eq } from "void/db";
import type { SQL } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import type { Caller } from "../caller";
import { recordTeam } from "../record-team";
import type { MemberRow } from "../team-row";

type Departure = {
  member: MemberRow;
  action: "member_left" | "member_removed";
  /** The role it must still have at that moment; a promotion in between keeps the member. */
  only: SQL;
};

/** Takes a member out of its team and records how it went. */
export async function dropMember(
  caller: Caller,
  { member, action, only }: Departure,
): Promise<void> {
  const { teamId, agentId, role } = member;
  await atomic([
    db
      .delete(agentTeamMembers)
      .where(and(eq(agentTeamMembers.teamId, teamId), eq(agentTeamMembers.agentId, agentId), only)),
    ...recordTeam(caller, {
      teamId,
      action,
      subjectAgentId: agentId,
      detail: { role },
      at: new Date(),
    }),
  ]);
}
