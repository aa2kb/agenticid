import type { MailRow } from "./select-own";
import { storedPeople } from "./stored-people";
import type { MailPerson } from "./stored-people";

export type MailSummary = Pick<
  MailRow,
  "id" | "threadId" | "direction" | "subject" | "snippet" | "attachmentCount"
> & { from: MailPerson; to: MailPerson[]; cc: MailPerson[]; at: string; read: boolean };

/** A message as the agent API lists it, without its text. */
export const toSummary = (row: MailRow): MailSummary => ({
  id: row.id,
  threadId: row.threadId || row.id,
  direction: row.direction,
  subject: row.subject,
  from: { address: row.fromAddress, name: row.fromName },
  to: storedPeople(row.toJson),
  cc: storedPeople(row.ccJson),
  snippet: row.snippet,
  at: row.receivedAt.toISOString(),
  read: row.direction === "out" || row.readAt !== null,
  attachmentCount: row.attachmentCount,
});
