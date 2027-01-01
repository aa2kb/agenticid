import { agentTeamMembers } from "@schema";
import { and, eq } from "void/db";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

import { makeOwner } from "./make-owner";

type HandOver = {
  workspaceId: string;
  teamId: string;
  /** The Owner until now, when there is one; it stays as a Member. */
  from: string | null;
  to: string;
  at: Date;
};

/** The statements that change a team's Owner, for one batch: the old one steps down, the new one joins and takes over. */
export function handOver({ workspaceId, teamId, from, to, at }: HandOver): SQLWrapper[] {
  const join = db
    .insert(agentTeamMembers)
    .values({ workspaceId, teamId, agentId: to, role: "member", createdAt: at })
    .onConflictDoNothing();
  if (from === null) return [join, makeOwner(teamId, to)];
  const stepDown = db
    .update(agentTeamMembers)
    .set({ role: "member" })
    .where(
      and(
        eq(agentTeamMembers.teamId, teamId),
        eq(agentTeamMembers.agentId, from),
        eq(agentTeamMembers.role, "owner"),
      ),
    );
  return [stepDown, join, makeOwner(teamId, to)];
}
