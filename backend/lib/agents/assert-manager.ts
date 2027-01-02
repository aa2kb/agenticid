import { agents } from "@schema";
import { eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";

/** Refuses a manager the agent cannot report to: it must be of the same workspace, not deactivated, and make no loop. */
export async function assertManager(
  workspaceId: string,
  managerId: string,
  agentId?: string,
): Promise<void> {
  const rows = await db
    .select({ id: agents.id, managerId: agents.managerId, status: agents.status })
    .from(agents)
    .where(eq(agents.workspaceId, workspaceId));
  const byId = new Map(rows.map((row) => [row.id, row]));
  const manager = byId.get(managerId);
  if (!manager || manager.status === "deactivated" || managerId === agentId) {
    throw new ApiProblemError(
      400,
      "invalid_manager",
      "managerId must be another agent of this workspace that is not deactivated",
    );
  }
  const seen = new Set<string>();
  for (
    let above = manager.managerId;
    above && !seen.has(above);
    above = byId.get(above)?.managerId ?? null
  ) {
    if (above === agentId) {
      throw new ApiProblemError(400, "manager_cycle", "That manager already reports to this agent");
    }
    seen.add(above);
  }
}
