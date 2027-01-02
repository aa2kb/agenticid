import type { InboxMessage } from "@/lib/console/types";

import { storedPeople } from "../mail/stored-people";
import type { MessageRow } from "./select-messages";

/** A message as the console's list shows it. */
export function toInboxMessage(row: MessageRow): InboxMessage {
  const [first] = storedPeople(row.toJson);
  return {
    direction: row.direction,
    threadId: row.threadId || row.id,
    toName: first?.name ?? "",
    toAddress: first?.address ?? "",
    id: row.id,
    subject: row.subject,
    fromName: row.fromName,
    fromAddress: row.fromAddress,
    agent: { slug: row.agentSlug, name: row.agentName, address: row.address },
    receivedAt: row.receivedAt.getTime(),
    attachmentCount: row.attachmentCount,
  };
}
