/**
 * Deactivation (the API's DELETE): the agent and its history stay, its keys are revoked, and new mail to its
 * address is refused (backend/lib/mail/recipients.ts). Repeating it changes nothing.
 */
import { agents, agentTeamMembers, agentTeams, apiKeys } from "@schema";
import { and, eq, isNull } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblem } from "../api/problem";
import type { Actor } from "../keys/actor";
import { auditByAgent } from "./audit-entry";
import { getAgent } from "./read";
import type { ApiAgent } from "./read";

/** Active teams this agent owns: deactivating it would leave them without an owner. */
async function activeTeamsOwned(workspaceId: string, agentId: string): Promise<string[]> {
  const rows = await db
    .select({ name: agentTeams.name })
    .from(agentTeamMembers)
    .innerJoin(agentTeams, eq(agentTeams.id, agentTeamMembers.teamId))
    .where(
      and(
        eq(agentTeamMembers.workspaceId, workspaceId),
        eq(agentTeamMembers.agentId, agentId),
        eq(agentTeamMembers.role, "owner"),
        eq(agentTeams.status, "active"),
      ),
    );
  return rows.map((r) => r.name);
}

export async function deactivateAgent(actor: Actor, agentId: string): Promise<ApiAgent> {
  const current = await getAgent(actor, agentId);
  if (agentId === actor.agentId) {
    throw new ApiProblem(409, "cannot_deactivate_self", "An agent cannot deactivate itself");
  }
  if (current.status === "deactivated") return current;
  const owned = await activeTeamsOwned(actor.workspaceId, agentId);
  if (owned.length > 0) {
    throw new ApiProblem(
      409,
      "owns_teams",
      `This agent owns ${owned.map((n) => `"${n}"`).join(", ")}. Transfer ownership (teams transfer) or archive the team first; an admin can assign a replacement owner`,
    );
  }
  const liveKeys = await db
    .select({ id: apiKeys.id })
    .from(apiKeys)
    .where(
      and(
        eq(apiKeys.workspaceId, actor.workspaceId),
        eq(apiKeys.agentId, agentId),
        isNull(apiKeys.revokedAt),
      ),
    );
  const at = new Date();
  await atomic([
    db
      .update(agents)
      .set({ status: "deactivated" })
      .where(and(eq(agents.workspaceId, actor.workspaceId), eq(agents.id, agentId))),
    db
      .update(apiKeys)
      .set({ revokedAt: at })
      .where(
        and(
          eq(apiKeys.workspaceId, actor.workspaceId),
          eq(apiKeys.agentId, agentId),
          isNull(apiKeys.revokedAt),
        ),
      ),
    ...liveKeys.map((k) => auditByAgent(actor, "api_key.revoked", "api_key", k.id, at)),
    auditByAgent(actor, "agent.deactivated", "agent", agentId, at),
  ]);
  return getAgent(actor, agentId);
}

/** Brings a deactivated agent back. Its keys stay revoked (issue new ones) and it rejoins All Agents at once. */
export async function reactivateAgent(actor: Actor, agentId: string): Promise<ApiAgent> {
  const current = await getAgent(actor, agentId);
  if (current.status !== "deactivated") return current;
  await atomic([
    db
      .update(agents)
      .set({ status: "active" })
      .where(and(eq(agents.workspaceId, actor.workspaceId), eq(agents.id, agentId))),
    auditByAgent(actor, "agent.reactivated", "agent", agentId),
  ]);
  return getAgent(actor, agentId);
}
