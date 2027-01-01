import { messages } from "@schema";
import { eq } from "void/db";
import { storage } from "void/storage";

/** One immutable envelope per accepted delivery. The original RFC 822 bytes follow the JSON line. */
import { db } from "@/server/database";

import { readOnly } from "../cutover";
import { newId } from "../ids";
import { logFailure } from "../log-failure";
import { parseMail } from "./parse";
import { findRecipient } from "./recipients";
import type { Recipient } from "./recipients";
import { storeMail } from "./store";
import type { Envelope } from "./store";

const prefix = "deferred-mail/v1/";
type Delivery = { id: string; at: number; recipient: Recipient; envelope: Envelope };

export async function deferMail(
  recipient: Recipient,
  envelope: Envelope,
  raw: ArrayBuffer,
): Promise<string> {
  const id = newId("msg");
  const header = new TextEncoder().encode(
    `${JSON.stringify({ id, at: Date.now(), recipient, envelope })}\n`,
  );
  const bytes = new Uint8Array(header.length + raw.byteLength);
  bytes.set(header);
  bytes.set(new Uint8Array(raw), header.length);
  // Let a storage failure escape the handler. Never acknowledge an undurable delivery.
  await storage.put(prefix + id, bytes);
  return id;
}

async function replay(key: string): Promise<void> {
  const object = await storage.get(key);
  if (!object) return;
  const bytes = new Uint8Array(await object.arrayBuffer());
  const boundary = bytes.indexOf(10);
  if (boundary < 1) throw new Error("Invalid archived envelope");
  const { id, at, recipient, envelope } = JSON.parse(
    new TextDecoder().decode(bytes.subarray(0, boundary)),
  ) as Delivery;
  if (prefix + id !== key) throw new Error("Delivery ID mismatch");
  const [saved] = await db.select().from(messages).where(eq(messages.id, id)).limit(1);
  if (saved) {
    if (
      saved.mailboxId !== recipient.mailboxId ||
      saved.workspaceId !== recipient.workspaceId ||
      saved.agentId !== recipient.agentId
    ) {
      throw new Error("Delivery owner changed");
    }
  } else {
    const current = await findRecipient(envelope.to);
    if (
      !current ||
      current.mailboxId !== recipient.mailboxId ||
      current.agentId !== recipient.agentId ||
      current.workspaceId !== recipient.workspaceId
    ) {
      throw new Error("Delivery needs recipient review");
    }
    const raw = bytes.slice(boundary + 1).buffer;
    await storeMail(recipient, envelope, raw, await parseMail(raw), new Date(at), id);
  }
  await storage.delete(key);
}

export async function drainDeferredMail(): Promise<void> {
  if (readOnly()) return;
  // Bound the work and memory of a single tick. Retain failed objects for retry or operator review.
  const page = await storage.list({ prefix, limit: 100 });
  let processed = 0;
  for (const object of page.objects) {
    try {
      await replay(object.key);
      if (++processed >= 5) break;
    } catch (error) {
      logFailure("Deferred delivery retained for retry")(error);
    }
  }
}
