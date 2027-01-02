import { agents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Who } from "./access";

/** Whether this is an active agent of the caller's workspace. */
export async function isActiveAgent({ workspaceId }: Who, agentId: string): Promise<boolean> {
  const [agent] = await db
    .select({ status: agents.status })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.id, agentId)))
    .limit(1);
  return agent?.status === "active";
}
