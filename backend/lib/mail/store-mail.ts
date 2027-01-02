import { auditLog, messages } from "@schema";
import type { SQLWrapper } from "void/db";
import { eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { newId } from "../ids";
import { attachmentInserts } from "./attachment-inserts";
import { findThreadId } from "./find-thread-id";
import type { StoredMailFile } from "./mail-file";
import { mailPrefix } from "./mail-prefix";
import type { ParsedMail } from "./parse";
import { placeFiles } from "./place-files";
import type { Recipient } from "./recipients";
import { storeObjects } from "./store-objects";

export type Envelope = { from: string; to: string };
type Arrival = {
  recipient: Recipient;
  envelope: Envelope;
  raw: ArrayBuffer;
  mail: ParsedMail;
  receivedAt?: Date;
  /** The id a deferred delivery was given when it was accepted. */
  replayId?: string;
};
type Placed = { id: string; receivedAt: Date; rawKey: string; files: StoredMailFile[] };

/** Extracted to their own objects; a Worker has a limited number of subrequests. The raw message keeps all. */
const MAX_EXTRACTED_ATTACHMENTS = 20;

function placeArrival({ recipient, mail, receivedAt = new Date(), replayId }: Arrival): Placed {
  const id = replayId ?? newId("msg");
  const prefix = mailPrefix(recipient, receivedAt);
  // Concurrent replays must never clean up an object referenced by the winning transaction.
  const rawKey = `${prefix}/${replayId ? newId("delivery") : id}.eml`;
  const extracted = mail.attachments.slice(0, MAX_EXTRACTED_ATTACHMENTS);
  return { id, receivedAt, rawKey, files: placeFiles(extracted, { prefix, messageId: id }) };
}

function messageInsert(arrival: Arrival, placed: Placed, threadId: string): SQLWrapper {
  const { recipient, envelope, raw, mail } = arrival;
  const { workspaceId, agentId, mailboxId } = recipient;
  const { attachments: all, ...fields } = mail;
  const { id, receivedAt, rawKey } = placed;
  return db.insert(messages).values({
    ...fields,
    id,
    threadId,
    workspaceId,
    agentId,
    mailboxId,
    envelopeFrom: envelope.from,
    envelopeTo: envelope.to,
    fromAddress: fields.fromAddress || envelope.from,
    sizeBytes: raw.byteLength,
    rawKey,
    attachmentCount: all.length,
    receivedAt,
  });
}

const auditInsert = (workspaceId: string, { id, receivedAt }: Placed): SQLWrapper =>
  db.insert(auditLog).values({
    id: newId("au"),
    workspaceId,
    actorType: "system",
    action: "message.received",
    targetType: "message",
    targetId: id,
    createdAt: receivedAt,
  });

async function isStored({ id, rawKey }: Placed): Promise<boolean> {
  const [saved] = await db
    .select({ key: messages.rawKey })
    .from(messages)
    .where(eq(messages.id, id))
    .limit(1);
  return saved?.key === rawKey;
}

/**
 * Writes one received mail: the raw message and its files, then the rows together. Returns the message's id. If anything
 * fails, nothing of it is kept and the error is thrown, so the sender retries.
 */
export async function storeMail(arrival: Arrival): Promise<string> {
  const { recipient, mail } = arrival;
  const { workspaceId } = recipient;
  const placed = placeArrival(arrival);
  const { id, rawKey, files } = placed;
  const threadId = (await findThreadId(recipient, mail)) ?? id;
  const original = { key: rawKey, content: arrival.raw, contentType: "message/rfc822" };
  const commit = async (): Promise<void> =>
    atomic([
      messageInsert(arrival, placed, threadId),
      ...attachmentInserts(files, { workspaceId, messageId: id }),
      auditInsert(workspaceId, placed),
    ]);
  // The commit of a replay that was interrupted may have succeeded.
  const check = arrival.replayId ? { isCommitted: async () => isStored(placed) } : {};
  await storeObjects([original, ...files], { commit, ...check });
  return id;
}
