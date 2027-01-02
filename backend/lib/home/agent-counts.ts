import { agents } from "@schema";
import { count, eq } from "void/db";

import { db } from "@/server/database";

type AgentCounts = {
  /** Every agent, whatever its status. */
  agentCount: number;
  activeAgents: number;
  deactivatedAgents: number;
};

/** How many agents a workspace has: all, active and deactivated. */
export async function agentCounts(workspaceId: string): Promise<AgentCounts> {
  const rows = await db
    .select({ status: agents.status, count: count() })
    .from(agents)
    .where(eq(agents.workspaceId, workspaceId))
    .groupBy(agents.status);
  const withStatus = (status: "active" | "deactivated"): number =>
    rows.find((row) => row.status === status)?.count ?? 0;
  return {
    agentCount: rows.reduce((total, row) => total + row.count, 0),
    activeAgents: withStatus("active"),
    deactivatedAgents: withStatus("deactivated"),
  };
}
