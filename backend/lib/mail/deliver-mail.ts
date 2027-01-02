import { sendEmail } from "void/email";
import type { SendEmailOptions, SendEmailResult } from "void/email";

import type { MailFileContent } from "./mail-file";
import type { Outgoing } from "./outgoing";
import { problemFor } from "./problem-for";
import type { Sender } from "./sender-of";
import type { Rejected } from "./without-missing-mailboxes";

/** `messageIds`: the ids the service gave the accepted copies, each once. */
export type Delivered = { messageIds: string[]; rejected: Rejected[] };

function emailOf(sender: Sender, out: Outgoing, files: MailFileContent[]): SendEmailOptions {
  const { address, name } = sender;
  const { to, cc, bcc, subject, text, html, reply } = out;
  return {
    from: { email: address, ...(name ? { name } : {}) },
    to,
    ...(cc.length > 0 ? { cc } : {}),
    ...(bcc.length > 0 ? { bcc } : {}),
    subject,
    text,
    ...(html === undefined ? {} : { html }),
    attachments: files.map(({ filename, content, contentType }) => ({
      filename,
      content,
      contentType,
    })),
    ...(reply?.inReplyTo
      ? { threading: { inReplyTo: reply.inReplyTo, references: reply.references } }
      : {}),
  };
}

function readResult(result: SendEmailResult): Delivered {
  if (result.ok) return { messageIds: result.ids.map(({ messageId }) => messageId), rejected: [] };
  if ("error" in result) throw problemFor(result.error);
  const messageIds = result.deliveries.flatMap((one) => (one.ok ? [one.messageId] : []));
  const refused = result.deliveries.flatMap((one) =>
    one.ok ? [] : [{ address: one.recipient, code: one.error.code }],
  );
  if (messageIds.length === 0) throw problemFor(refused[0] ?? { code: "UPSTREAM_ERROR" });
  return { messageIds, rejected: refused };
}

/** Hands a message to the sending service. Refuses when no recipient was accepted, and names those that were not. */
export async function deliverMail(
  sender: Sender,
  out: Outgoing,
  files: MailFileContent[],
): Promise<Delivered> {
  const { messageIds, rejected } = readResult(await sendEmail(emailOf(sender, out, files)));
  return { messageIds: [...new Set(messageIds)], rejected };
}
