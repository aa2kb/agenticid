import type { MessageDetail } from "@/lib/console/types";

import { storedPeople } from "../mail/stored-people";
import { findMessage } from "./find-message";
import { listAttachments } from "./list-attachments";
import { listConversation } from "./list-conversation";
import { textOf } from "./text-of";
import { toInboxMessage } from "./to-inbox-message";

/** One message for the reading pane: its row, the text of the stored mail, its conversation and its files. */
export async function readMessage(
  workspaceId: string,
  messageId: string,
): Promise<MessageDetail | null> {
  const row = await findMessage(workspaceId, messageId);
  if (!row) return null;
  const [files, conversation, body] = await Promise.all([
    listAttachments(workspaceId, row.id),
    listConversation(workspaceId, row),
    textOf(row),
  ]);
  const base = `/api/messages/${row.id}` as const;
  return {
    ...toInboxMessage(row),
    body,
    recipients: storedPeople(row.toJson),
    conversation: conversation.length > 1 ? conversation : [],
    files: files.map(({ id, filename, sizeBytes }) => ({
      id,
      filename: filename || "attachment",
      sizeBytes,
      href: `${base}/attachments/${id}`,
    })),
    // A sent message is stored as a record, not as mail you could open elsewhere.
    rawHref: row.direction === "in" ? `${base}/raw` : null,
  };
}
