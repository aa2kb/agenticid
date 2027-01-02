import { storage } from "void/storage";

import { newId } from "../ids";
import { DEFERRED_PREFIX } from "./deferred-prefix";
import type { Recipient } from "./recipients";
import type { Envelope } from "./store-mail";

/**
 * Keeps an accepted delivery until the app can write again. One immutable envelope per delivery: a JSON line, followed by the
 * original RFC 822 bytes. Returns the id the message will get.
 */
export async function deferMail(
  recipient: Recipient,
  envelope: Envelope,
  raw: ArrayBuffer,
): Promise<string> {
  const id = newId("msg");
  const line = `${JSON.stringify({ id, at: Date.now(), recipient, envelope })}\n`;
  const header = new TextEncoder().encode(line);
  const bytes = new Uint8Array(header.length + raw.byteLength);
  bytes.set(header);
  bytes.set(new Uint8Array(raw), header.length);
  // Let a storage failure escape the handler. Never acknowledge an undurable delivery.
  await storage.put(DEFERRED_PREFIX + id, bytes);
  return id;
}
