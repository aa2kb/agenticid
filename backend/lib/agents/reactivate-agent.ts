import { agents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import type { Actor } from "../keys/actor";
import { agentAuthor } from "./agent-author";
import { auditEntry } from "./audit-entry";
import { getAgent } from "./get-agent";
import type { ApiAgent } from "./to-api-agent";

/** Brings a deactivated agent back. Its keys stay revoked (issue new ones) and it rejoins All Agents at once. */
export async function reactivateAgent(actor: Actor, agentId: string): Promise<ApiAgent> {
  const current = await getAgent(actor, agentId);
  if (current.status !== "deactivated") return current;
  await atomic([
    db
      .update(agents)
      .set({ status: "active" })
      .where(and(eq(agents.workspaceId, actor.workspaceId), eq(agents.id, agentId))),
    auditEntry(agentAuthor(actor), "agent.reactivated", "agent", agentId),
  ]);
  return getAgent(actor, agentId);
}
