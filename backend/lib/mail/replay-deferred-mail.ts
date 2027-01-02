import { messages } from "@schema";
import { eq } from "void/db";
import { storage } from "void/storage";

import { db } from "@/server/database";

import { parseMail } from "./parse";
import { readDeferredMail } from "./read-deferred-mail";
import { findRecipient } from "./recipients";
import type { Recipient } from "./recipients";
import { storeMail } from "./store-mail";

const isSameOwner = (found: Recipient, recipient: Recipient): boolean =>
  found.mailboxId === recipient.mailboxId &&
  found.workspaceId === recipient.workspaceId &&
  found.agentId === recipient.agentId;

/**
 * Stores one kept delivery as a message, then removes the kept copy. A delivery already stored is only removed. Refuses when
 * the address belongs to another mailbox by now, so mail never reaches an agent it was not accepted for.
 */
export async function replayDeferredMail(key: string): Promise<void> {
  const object = await storage.get(key);
  if (!object) return;
  const delivery = readDeferredMail(key, new Uint8Array(await object.arrayBuffer()));
  const { id, at, recipient, envelope, raw } = delivery;
  const [saved] = await db.select().from(messages).where(eq(messages.id, id)).limit(1);
  if (saved) {
    if (!isSameOwner(saved, recipient)) throw new Error("Delivery owner changed");
  } else {
    const current = await findRecipient(envelope.to);
    if (!current || !isSameOwner(current, recipient)) {
      throw new Error("Delivery needs recipient review");
    }
    const mail = await parseMail(raw);
    await storeMail({ recipient, envelope, raw, mail, receivedAt: new Date(at), replayId: id });
  }
  await storage.delete(key);
}
