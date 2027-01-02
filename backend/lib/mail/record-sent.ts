import { auditLog, messages } from "@schema";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblemError } from "../api/problem";
import { newId } from "../ids";
import type { Actor } from "../keys/actor";
import { logFailure } from "../log-failure";
import { attachmentInserts } from "./attachment-inserts";
import { bracketed } from "./bracketed";
import type { MailFileContent } from "./mail-file";
import { mailPrefix } from "./mail-prefix";
import type { Outgoing } from "./outgoing";
import { placeFiles } from "./place-files";
import type { Sender } from "./sender-of";
import { storeObjects } from "./store-objects";

type Sent = {
  sender: Sender;
  out: Outgoing;
  files: MailFileContent[];
  /** The ids the sending service gave it. */
  messageIds: string[];
};
type Placed = { id: string; at: Date; recordKey: string; record: Uint8Array };

const SNIPPET = 200;

const named = (list: string[]): string =>
  JSON.stringify(list.map((address) => ({ address: address.toLowerCase(), name: "" })));
const snippetOf = (text: string): string => text.replaceAll(/\s+/g, " ").trim().slice(0, SNIPPET);

/** The sent message as it is kept in the file storage. */
function recordOf({ sender, out }: Sent, at: Date): Uint8Array {
  const { to, cc, bcc, subject, text, html = null } = out;
  const from = { address: sender.address, name: sender.name };
  const record = { from, to, cc, bcc, subject, text, html, sentAt: at.toISOString() };
  return new TextEncoder().encode(JSON.stringify(record));
}

function messageInsert(actor: Actor, sent: Sent, placed: Placed): SQLWrapper {
  const { sender, out, files, messageIds } = sent;
  const { id, at, recordKey, record } = placed;
  const [firstId] = messageIds;
  return db.insert(messages).values({
    id,
    workspaceId: actor.workspaceId,
    agentId: actor.agentId,
    mailboxId: sender.mailboxId,
    envelopeFrom: sender.address,
    envelopeTo: out.to[0] ?? "",
    fromAddress: sender.address,
    fromName: sender.name,
    subject: out.subject,
    snippet: snippetOf(out.text),
    sizeBytes: record.byteLength,
    rawKey: recordKey,
    messageIdHeader: firstId ? bracketed(firstId) : "",
    providerMessageId: messageIds.join(" "),
    inReplyTo: out.reply?.inReplyTo ?? "",
    referencesHeader: out.reply?.references ?? "",
    direction: "out",
    threadId: out.reply?.threadId ?? id,
    toJson: named(out.to),
    ccJson: named(out.cc),
    attachmentCount: files.length,
    receivedAt: at,
    readAt: at,
  });
}

const auditInsert = ({ workspaceId, agentId }: Actor, { id, at }: Placed): SQLWrapper =>
  db.insert(auditLog).values({
    id: newId("au"),
    workspaceId,
    actorType: "agent",
    actorId: agentId,
    action: "message.sent",
    targetType: "message",
    targetId: id,
    createdAt: at,
  });

/** The mail is gone; keep the answer honest rather than letting the caller send it twice. */
function refuseUnrecorded(error: unknown): never {
  logFailure("sent mail could not be stored", "error")(error);
  throw new ApiProblemError(
    503,
    "sending_unavailable",
    "The message was sent but could not be recorded. Do not send it again",
  );
}

/** Stores a message that was sent, like a received one with direction `out`. Returns its id. */
export async function recordSent(actor: Actor, sent: Sent): Promise<string> {
  const id = newId("msg");
  const at = new Date();
  const prefix = mailPrefix(actor, at);
  const placed = { id, at, recordKey: `${prefix}/${id}.json`, record: recordOf(sent, at) };
  const files = placeFiles(sent.files, { prefix, messageId: id });
  const record = {
    key: placed.recordKey,
    content: placed.record,
    contentType: "application/json",
  };
  await storeObjects([record, ...files], {
    commit: async () =>
      atomic([
        messageInsert(actor, sent, placed),
        ...attachmentInserts(files, { workspaceId: actor.workspaceId, messageId: id }),
        auditInsert(actor, placed),
      ]),
    onRemoved: refuseUnrecorded,
  });
  return id;
}
