/**
 * Writes one received mail: the raw message and its attachments to R2, then the rows to D1 in one batch.
 * If anything fails, the objects written so far are removed and the error is rethrown, so the sender retries.
 */
import { attachments, auditLog, messages } from "@schema";
import { eq } from "void/db";
import { storage } from "void/storage";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { newId } from "../ids";
import type { ParsedMail } from "./parse";
import type { Recipient } from "./recipients";
import { findThreadId } from "./threads";

/** Extracted to their own objects; a Worker has a limited number of subrequests. The raw message keeps all. */
export const MAX_EXTRACTED_ATTACHMENTS = 20;

export interface Envelope {
  from: string;
  to: string;
}

export function mailPrefix(r: Recipient, receivedAt: Date): string {
  const month = String(receivedAt.getUTCMonth() + 1).padStart(2, "0");
  return `ws/${r.workspaceId}/mail/${r.agentId}/${receivedAt.getUTCFullYear()}/${month}`;
}

export async function storeMail(
  r: Recipient,
  envelope: Envelope,
  raw: ArrayBuffer,
  mail: ParsedMail,
  receivedAt = new Date(),
  replayId?: string,
): Promise<string> {
  const id = replayId ?? newId("msg");
  const prefix = mailPrefix(r, receivedAt);
  // Concurrent replays must never clean up an object referenced by the winning transaction.
  const rawKey = `${prefix}/${replayId ? newId("delivery") : id}.eml`;
  const files = mail.attachments.slice(0, MAX_EXTRACTED_ATTACHMENTS).map((a) => {
    const attachmentId = newId("att");
    return { ...a, id: attachmentId, key: `${prefix}/att/${id}/${attachmentId}` };
  });
  const threadId =
    (await findThreadId(r.workspaceId, r.agentId, mail.inReplyTo, mail.referencesHeader)) ?? id;
  const written: string[] = [];
  const put = async (key: string, body: ArrayBuffer | Uint8Array, contentType: string) => {
    await storage.put(key, body, { httpMetadata: { contentType } });
    written.push(key);
  };

  try {
    await put(rawKey, raw, "message/rfc822");
    for (const file of files) await put(file.key, file.content, file.contentType);

    const { attachments: all, ...fields } = mail;
    await atomic([
      db.insert(messages).values({
        ...fields,
        id,
        threadId,
        workspaceId: r.workspaceId,
        agentId: r.agentId,
        mailboxId: r.mailboxId,
        envelopeFrom: envelope.from,
        envelopeTo: envelope.to,
        fromAddress: fields.fromAddress || envelope.from,
        sizeBytes: raw.byteLength,
        rawKey,
        attachmentCount: all.length,
        receivedAt,
      }),
      // One statement per row: D1 limits the bound parameters of a statement.
      ...files.map((f) =>
        db.insert(attachments).values({
          id: f.id,
          workspaceId: r.workspaceId,
          messageId: id,
          filename: f.filename,
          contentType: f.contentType,
          sizeBytes: f.content.byteLength,
          r2Key: f.key,
        }),
      ),
      db.insert(auditLog).values({
        id: newId("au"),
        workspaceId: r.workspaceId,
        actorType: "system",
        action: "message.received",
        targetType: "message",
        targetId: id,
        createdAt: receivedAt,
      }),
    ]);
  } catch (error) {
    if (replayId) {
      // An interrupted commit may have succeeded. Leave the objects alone if verification fails.
      const [saved] = await db
        .select({ key: messages.rawKey })
        .from(messages)
        .where(eq(messages.id, id))
        .limit(1);
      if (saved?.key === rawKey) return id;
    }
    if (written.length > 0) await storage.delete(written);
    throw error;
  }
  return id;
}
