import { agents, apiKeys } from "@schema";
import { and, eq, isNull } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblemError } from "../api/problem";
import type { Actor } from "../keys/actor";
import { agentAuthor } from "./agent-author";
import { auditEntry } from "./audit-entry";
import { getAgent } from "./get-agent";
import { ownedTeamNames } from "./owned-team-names";
import type { ApiAgent } from "./to-api-agent";

/** Ends every live key of the agent and the agent itself, each with its audit row. */
async function endAgent(actor: Actor, agentId: string): Promise<void> {
  const { workspaceId } = actor;
  const author = agentAuthor(actor);
  const live = and(
    eq(apiKeys.workspaceId, workspaceId),
    eq(apiKeys.agentId, agentId),
    isNull(apiKeys.revokedAt),
  );
  const liveKeys = await db.select({ id: apiKeys.id }).from(apiKeys).where(live);
  const at = new Date();
  await atomic([
    db
      .update(agents)
      .set({ status: "deactivated" })
      .where(and(eq(agents.workspaceId, workspaceId), eq(agents.id, agentId))),
    db.update(apiKeys).set({ revokedAt: at }).where(live),
    ...liveKeys.map((key) => auditEntry(author, "api_key.revoked", "api_key", key.id, at)),
    auditEntry(author, "agent.deactivated", "agent", agentId, at),
  ]);
}

/**
 * Deactivation (the API's DELETE): the agent and its history stay, its keys are revoked, and new mail to its
 * address is refused (backend/lib/mail/recipients.ts). Repeating it changes nothing.
 */
export async function deactivateAgent(actor: Actor, agentId: string): Promise<ApiAgent> {
  const current = await getAgent(actor, agentId);
  if (agentId === actor.agentId) {
    throw new ApiProblemError(409, "cannot_deactivate_self", "An agent cannot deactivate itself");
  }
  if (current.status === "deactivated") return current;
  const owned = await ownedTeamNames(actor.workspaceId, agentId);
  if (owned.length > 0) {
    throw new ApiProblemError(
      409,
      "owns_teams",
      `This agent owns ${owned.map((name) => `"${name}"`).join(", ")}. Transfer ownership (teams transfer) or archive the team first; an admin can assign a replacement owner`,
    );
  }
  await endAgent(actor, agentId);
  return getAgent(actor, agentId);
}
