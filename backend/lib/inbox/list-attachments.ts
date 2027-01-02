import { attachments } from "@schema";
import { and, asc, eq } from "void/db";

import { db } from "@/server/database";

/** The files of one message of the workspace. */
export async function listAttachments(
  workspaceId: string,
  messageId: string,
): Promise<(typeof attachments.$inferSelect)[]> {
  return db
    .select()
    .from(attachments)
    .where(and(eq(attachments.workspaceId, workspaceId), eq(attachments.messageId, messageId)))
    .orderBy(asc(attachments.id));
}
