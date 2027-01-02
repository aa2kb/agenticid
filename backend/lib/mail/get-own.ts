import type { Actor } from "../keys/actor";
import { findOwn } from "./find-own";
import { messageDetail } from "./message-detail";
import type { MailDetail } from "./message-detail";

/** One message of the agent's own mail with its text. */
export async function getOwn(actor: Actor, id: string): Promise<MailDetail> {
  return messageDetail(actor, await findOwn(actor, id));
}
