import { agentTeamMembers } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { MemberRow } from "./team-row";

/** An agent's stored membership of a custom team, or null when it has none. */
export async function memberRow(
  workspaceId: string,
  teamId: string,
  agentId: string,
): Promise<MemberRow | null> {
  const [member] = await db
    .select()
    .from(agentTeamMembers)
    .where(
      and(
        eq(agentTeamMembers.workspaceId, workspaceId),
        eq(agentTeamMembers.teamId, teamId),
        eq(agentTeamMembers.agentId, agentId),
      ),
    )
    .limit(1);
  return member ?? null;
}
