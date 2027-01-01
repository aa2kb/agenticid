import { agentTeamInvitations } from "@schema";
import { and, eq } from "void/db";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

import type { Caller } from "../caller";
import { recordTeam } from "../record-team";
import { closedProblem } from "./closed-problem";
import type { InvitationRow } from "./invitation-info";

type Closing = {
  status: "accepted" | "declined" | "revoked";
  at: Date;
  /** What changes together with the answer, before it is recorded. */
  effects?: SQLWrapper[];
};

/**
 * Closes a pending invitation and records it, once: when another request closed it a moment earlier, the same outcome
 * is fine and any other one is a 409.
 */
export async function closeInvitation(
  caller: Caller,
  { id, teamId, agentId }: InvitationRow,
  { status, at, effects = [] }: Closing,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [changed] = await tx
      .update(agentTeamInvitations)
      .set({ status, respondedAt: at })
      .where(and(eq(agentTeamInvitations.id, id), eq(agentTeamInvitations.status, "pending")))
      .returning({ id: agentTeamInvitations.id });
    if (!changed) {
      const [winner] = await tx
        .select({ status: agentTeamInvitations.status })
        .from(agentTeamInvitations)
        .where(eq(agentTeamInvitations.id, id));
      if (winner?.status === status) return;
      throw closedProblem("invalidated");
    }
    const action = `invitation_${status}`;
    const detail = { invitationId: id };
    const record = recordTeam(caller, { teamId, action, subjectAgentId: agentId, detail, at });
    for (const statement of [...effects, ...record]) await tx.execute(statement.getSQL());
  });
}
