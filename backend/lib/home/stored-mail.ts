import { attachments, messages } from "@schema";
import { count, eq, sum } from "void/db";

import type { HomeStats } from "@/lib/console/types";
import { db } from "@/server/database";

/** All messages ever, received and sent, and what they take up: the raw mails plus the attachments stored beside them. */
export async function storedMail(
  workspaceId: string,
): Promise<Pick<HomeStats, "messageCount" | "storedBytes">> {
  const [[mail], [files]] = await Promise.all([
    db
      .select({ count: count(), bytes: sum(messages.sizeBytes) })
      .from(messages)
      .where(eq(messages.workspaceId, workspaceId)),
    db
      .select({ bytes: sum(attachments.sizeBytes) })
      .from(attachments)
      .where(eq(attachments.workspaceId, workspaceId)),
  ]);
  return {
    messageCount: mail?.count ?? 0,
    storedBytes: Number(mail?.bytes ?? 0) + Number(files?.bytes ?? 0),
  };
}
