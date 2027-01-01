import { agents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblem } from "../api/problem";
import type { AgentPatch } from "../api/schemas";
/** Changes profile fields. The slug, and so the mail address, never changes. */
import { requireAdmin, requireManager } from "../keys/access";
import type { Actor } from "../keys/actor";
import { auditByAgent } from "./audit-entry";
import { assertManager } from "./manager-check";
import { getAgent } from "./read";
import type { ApiAgent } from "./read";

export async function updateAgent(
  actor: Actor,
  agentId: string,
  patch: AgentPatch,
): Promise<ApiAgent> {
  if (patch.role) requireAdmin(actor);
  if (!patch.role || Object.keys(patch).length > 1) requireManager(actor);
  const current = await getAgent(actor, agentId);
  if (current.status === "deactivated") {
    throw new ApiProblem(409, "agent_deactivated", "A deactivated agent cannot be changed");
  }
  if (patch.role && current.status !== "active") {
    throw new ApiProblem(409, "agent_not_active", "Choose an active agent");
  }
  const roleChanged = patch.role && current.role !== patch.role;
  if (patch.role && !roleChanged && Object.keys(patch).length === 1) return current;
  if (patch.managerId) await assertManager(actor.workspaceId, patch.managerId, agentId);
  try {
    await atomic([
      db
        .update(agents)
        .set(patch)
        .where(and(eq(agents.workspaceId, actor.workspaceId), eq(agents.id, agentId))),
      ...(roleChanged ? [auditByAgent(actor, `agent.role_${patch.role}`, "agent", agentId)] : []),
      ...(!patch.role || Object.keys(patch).length > 1
        ? [auditByAgent(actor, "agent.updated", "agent", agentId)]
        : []),
    ]);
  } catch (error) {
    // Another edit changed the reporting line in between; the database refused the loop.
    if (patch.managerId) await assertManager(actor.workspaceId, patch.managerId, agentId);
    throw error;
  }
  return getAgent(actor, agentId);
}
