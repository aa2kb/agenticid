import { listAttachments } from "../inbox/list-attachments";
import { textOf } from "../inbox/text-of";
import type { Actor } from "../keys/actor";
import type { MailRow } from "./select-own";
import { toSummary } from "./to-summary";
import type { MailSummary } from "./to-summary";

type MailFile = { id: string; filename: string; contentType: string; sizeBytes: number };
export type MailDetail = MailSummary & {
  body: string;
  messageId: string;
  inReplyTo: string;
  references: string;
  files: MailFile[];
};

/** A message with its plain text, its threading headers and its files. */
export async function messageDetail(actor: Actor, row: MailRow): Promise<MailDetail> {
  const files = await listAttachments(actor.workspaceId, row.id);
  return {
    ...toSummary(row),
    body: await textOf(row),
    messageId: row.messageIdHeader,
    inReplyTo: row.inReplyTo,
    references: row.referencesHeader,
    files: files.map(({ id, filename, contentType, sizeBytes }) => ({
      id,
      filename: filename || "attachment",
      contentType,
      sizeBytes,
    })),
  };
}
