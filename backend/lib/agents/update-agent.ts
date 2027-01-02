import { agents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblemError } from "../api/problem";
import type { AgentPatch } from "../api/schemas";
import type { Actor } from "../keys/actor";
import { requireAdmin } from "../keys/require-admin";
import { requireManager } from "../keys/require-manager";
import { agentAuthor } from "./agent-author";
import { assertManager } from "./assert-manager";
import { auditEntry } from "./audit-entry";
import { getAgent } from "./get-agent";
import type { ApiAgent } from "./to-api-agent";

/** Whether the patch changes anything besides the role. */
const changesProfile = (patch: AgentPatch): boolean => !patch.role || Object.keys(patch).length > 1;

/** The role needs an Admin key, every other field a manager key. */
function requireRights(actor: Actor, patch: AgentPatch): void {
  if (patch.role) requireAdmin(actor);
  if (changesProfile(patch)) requireManager(actor);
}

/** Refuses a deactivated agent, and a role for one that is not active. */
function assertChangeable({ status }: ApiAgent, patch: AgentPatch): void {
  if (status === "deactivated") {
    throw new ApiProblemError(409, "agent_deactivated", "A deactivated agent cannot be changed");
  }
  if (patch.role && status !== "active") {
    throw new ApiProblemError(409, "agent_not_active", "Choose an active agent");
  }
}

async function writePatch(actor: Actor, current: ApiAgent, patch: AgentPatch): Promise<void> {
  const { role } = patch;
  const author = agentAuthor(actor);
  const actions = [
    ...(role && role !== current.role ? [`agent.role_${role}`] : []),
    ...(changesProfile(patch) ? ["agent.updated"] : []),
  ];
  await atomic([
    db
      .update(agents)
      .set(patch)
      .where(and(eq(agents.workspaceId, actor.workspaceId), eq(agents.id, current.id))),
    ...actions.map((action) => auditEntry(author, action, "agent", current.id)),
  ]);
}

/** Changes profile fields or the role. The slug, and so the mail address, never changes. */
export async function updateAgent(
  actor: Actor,
  agentId: string,
  patch: AgentPatch,
): Promise<ApiAgent> {
  requireRights(actor, patch);
  const current = await getAgent(actor, agentId);
  assertChangeable(current, patch);
  if (!changesProfile(patch) && patch.role === current.role) return current;
  const checkManager = async (): Promise<void> => {
    if (patch.managerId) await assertManager(actor.workspaceId, patch.managerId, agentId);
  };
  await checkManager();
  try {
    await writePatch(actor, current, patch);
  } catch (error) {
    // Another edit changed the reporting line in between; the database refused the loop.
    await checkManager();
    throw error;
  }
  return getAgent(actor, agentId);
}
