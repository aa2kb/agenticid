import { messages } from "@schema";
import { count, eq } from "void/db";

import { db } from "@/server/database";

/** All messages of a workspace, received and sent. */
export async function messageTotal(workspaceId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(messages)
    .where(eq(messages.workspaceId, workspaceId));
  return row?.total ?? 0;
}
