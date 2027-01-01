import { agents } from "@schema";
import { and, eq, or } from "void/db";

import { db } from "@/server/database";

/** An agent given as an id or as a slug, as its id; an unknown reference stays as it is and fails where it is used. */
export async function agentIdOf(workspaceId: string, ref: string): Promise<string> {
  const [row] = await db
    .select({ id: agents.id })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), or(eq(agents.id, ref), eq(agents.slug, ref))))
    .limit(1);
  return row?.id ?? ref;
}
