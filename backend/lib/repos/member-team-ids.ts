import { agentTeamMembers } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Who } from "./model";

/** The ids of every custom team this agent is a member of, archived ones included. */
export async function memberTeamIds(agent: Who): Promise<Set<string>> {
  const rows = await db
    .select({ id: agentTeamMembers.teamId })
    .from(agentTeamMembers)
    .where(
      and(
        eq(agentTeamMembers.workspaceId, agent.workspaceId),
        eq(agentTeamMembers.agentId, agent.id),
      ),
    );
  return new Set(rows.map((row) => row.id));
}
