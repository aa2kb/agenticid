import { agentTeamMembers } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Caller } from "./caller";
import type { MemberRow } from "./team-row";

/** The custom teams the calling agent is stored in; none for a person who acts as no agent. */
export async function membershipsOf(caller: Caller): Promise<MemberRow[]> {
  if (!caller.agentId) return [];
  return db
    .select()
    .from(agentTeamMembers)
    .where(
      and(
        eq(agentTeamMembers.workspaceId, caller.workspaceId),
        eq(agentTeamMembers.agentId, caller.agentId),
      ),
    );
}
