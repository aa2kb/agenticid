import { ApiProblemError } from "../api/problem";
import type { Actor } from "../keys/actor";
import { decodeFiles } from "./decode-files";
import { deliverMail } from "./deliver-mail";
import { findOwn } from "./find-own";
import { messageDetail } from "./message-detail";
import type { MailDetail } from "./message-detail";
import type { Outgoing } from "./outgoing";
import { recordSent } from "./record-sent";
import { requireActiveSender } from "./require-active-sender";
import { requireRoom } from "./require-room";
import { withoutMissingMailboxes } from "./without-missing-mailboxes";
import type { Rejected } from "./without-missing-mailboxes";

export type SentMail = { message: MailDetail; rejected: Rejected[] };

function refuseNobody(missing: readonly Rejected[]): never {
  const names = missing.map(({ address }) => address).join(", ");
  const reason = names
    ? `No mailbox answers to ${names}. Check the address`
    : "A recipient address was refused";
  throw new ApiProblemError(422, "recipient_rejected", reason);
}

/**
 * Sends mail as an agent. The From is always the agent's own address and name; the caller never picks it. A message is
 * stored only after Email Service has accepted it, so a failed send leaves nothing behind.
 */
export async function sendMail(actor: Actor, requested: Outgoing): Promise<SentMail> {
  const sender = await requireActiveSender(actor);
  await requireRoom(actor);
  const { out, missing } = await withoutMissingMailboxes(requested);
  if (out.to.length === 0) refuseNobody(missing);
  const files = decodeFiles(out.attachments);
  const { messageIds, rejected } = await deliverMail(sender, out, files);
  const id = await recordSent(actor, { sender, out, files, messageIds });
  return {
    message: await messageDetail(actor, await findOwn(actor, id)),
    rejected: [...missing, ...rejected],
  };
}
