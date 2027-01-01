import { agents } from "@schema";
import { and, eq, or } from "void/db";

import { db } from "@/server/database";

type Assignee = { id: string; status: typeof agents.$inferSelect.status };

/** An agent of the workspace by id or slug. */
export async function findAssignee(
  workspaceId: string,
  ref: string,
): Promise<Assignee | undefined> {
  const [found] = await db
    .select({ id: agents.id, status: agents.status })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), or(eq(agents.id, ref), eq(agents.slug, ref))))
    .limit(1);
  return found;
}
