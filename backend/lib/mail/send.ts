import type { ReplyInput, SendInput } from "../api/mail-schemas";
import { notFound } from "../api/problem";
import type { Actor } from "../keys/actor";
import { findOwn } from "./find-own";
import { replyHeaders } from "./reply-headers";
import { replyRecipients } from "./reply-recipients";
import { sendMail } from "./send-mail";
import type { SentMail } from "./send-mail";
import { senderOf } from "./sender-of";

/** Sends a new message. */
export const sendNew = async (actor: Actor, input: SendInput): Promise<SentMail> =>
  sendMail(actor, input);

/** Answers a message of the agent's own mail. The reply stays in the thread of the message it answers. */
export async function replyTo(
  actor: Actor,
  messageId: string,
  { replyAll, text, html, attachments }: ReplyInput,
): Promise<SentMail> {
  const original = await findOwn(actor, messageId);
  const sender = await senderOf(actor);
  const { to, cc } = replyRecipients(original, { replyAll, sender: sender.address });
  const { subject, ...threading } = replyHeaders(original);
  const { threadId } = original;
  if (!threadId) throw notFound();
  const reply = { ...threading, threadId };
  return sendMail(actor, { to, cc, bcc: [], subject, text, html, attachments, reply });
}
