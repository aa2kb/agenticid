import { agentTeamInvitations, agentTeams } from "@schema";
import { eq } from "void/db";

import { DAY_MS } from "@/lib/planning/time-zone";
import { INVITATION_DAYS } from "@/lib/teams/rules";
import { db } from "@/server/database";

import { newId } from "../../ids";
import type { Caller } from "../caller";
import { recordTeam } from "../record-team";
import { teamError } from "../team-error";

type NewInvitation = {
  teamId: string;
  agentId: string;
  message: string;
  /** An expired invitation that was never answered; the new one takes its place. */
  replaces: string | undefined;
};

/** Stores a new invitation while the team is held, so it cannot be archived in between; returns its id. */
export async function storeInvitation(
  caller: Caller,
  { teamId, agentId, message, replaces }: NewInvitation,
): Promise<string> {
  const id = newId("inv");
  const at = new Date();
  const invite = db.insert(agentTeamInvitations).values({
    id,
    workspaceId: caller.workspaceId,
    teamId,
    agentId,
    invitedByType: caller.actorType,
    invitedById: caller.actorId,
    message: message.trim(),
    createdAt: at,
    expiresAt: new Date(at.getTime() + INVITATION_DAYS * DAY_MS),
  });
  await db.transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(agentTeams)
      .where(eq(agentTeams.id, teamId))
      .for("update");
    if (locked?.status !== "active") throw teamError.archived();
    if (replaces !== undefined) {
      await tx
        .update(agentTeamInvitations)
        .set({ status: "invalidated", respondedAt: at })
        .where(eq(agentTeamInvitations.id, replaces));
    }
    const detail = { invitationId: id };
    const event = { teamId, action: "member_invited", subjectAgentId: agentId, detail, at };
    for (const statement of [invite, ...recordTeam(caller, event)]) {
      await tx.execute(statement.getSQL());
    }
  });
  return id;
}
