import { messages } from "@schema";
import { eq } from "void/db";

import { selectMessages } from "./select-messages";
import type { MessageRow } from "./select-messages";

/** One message of the workspace, or null when it has none with this id. */
export async function findMessage(
  workspaceId: string,
  messageId: string,
): Promise<MessageRow | null> {
  const [row] = await selectMessages(workspaceId, {
    where: [eq(messages.id, messageId)],
    limit: 1,
  });
  return row ?? null;
}
