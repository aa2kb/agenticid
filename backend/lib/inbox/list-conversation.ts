import { messages } from "@schema";
import { asc, eq, or } from "void/db";

import type { InboxMessage } from "@/lib/console/types";

import { selectMessages } from "./select-messages";
import type { MessageRow } from "./select-messages";
import { toInboxMessage } from "./to-inbox-message";

const CONVERSATION_MAX = 50;

/** The messages of one conversation, oldest first, received and sent together. */
export async function listConversation(
  workspaceId: string,
  row: MessageRow,
): Promise<InboxMessage[]> {
  const thread = row.threadId || row.id;
  const rows = await selectMessages(workspaceId, {
    where: [
      eq(messages.agentId, row.agentId),
      or(eq(messages.threadId, thread), eq(messages.id, thread)),
    ],
    order: [asc(messages.receivedAt), asc(messages.id)],
    limit: CONVERSATION_MAX,
  });
  return rows.map((found) => toInboxMessage(found));
}
