import { attachments } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { downloadResponse } from "./download-response";

/** One file of a message as a download, or null when the workspace has no such file on that message. */
export async function attachmentDownload(
  workspaceId: string,
  messageId: string,
  attachmentId: string,
): Promise<Response | null> {
  const [file] = await db
    .select()
    .from(attachments)
    .where(
      and(
        eq(attachments.workspaceId, workspaceId),
        eq(attachments.messageId, messageId),
        eq(attachments.id, attachmentId),
      ),
    )
    .limit(1);
  return file ? downloadResponse(file.r2Key, file.filename) : null;
}
