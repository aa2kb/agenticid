/**
 * Sending mail as an agent. The From is always the agent's own address and name; the caller never picks it.
 * A message is stored (R2 record, D1 rows, audit entry) only after Email Service has accepted it, so a failed send
 * leaves nothing behind. A sent message is stored like a received one, with direction `out`.
 */
import { attachments, auditLog, messages } from "@schema";
import { and, count, eq, gte } from "void/db";
import { sendEmail } from "void/email";
import type { SendEmailError } from "void/email";
import { storage } from "void/storage";

import { MAIL_DOMAIN } from "@/lib/brand";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import type { ReplyInput, SendInput } from "../api/mail-schemas";
import { ApiProblem, notFound } from "../api/problem";
import { decodeBase64 } from "../decode-base64";
import { newId } from "../ids";
import type { Actor } from "../keys/actor";
import { MAX_ATTACHMENT_BYTES, MAX_RECIPIENTS, MAX_SENT_PER_AGENT_PER_DAY } from "./limits";
import { detail, findOwn, senderOf } from "./own";
import { findRecipient } from "./recipients";
import { mailPrefix } from "./store";
import { bracketed, messageIdsOf } from "./threads";

const DAY_MS = 24 * 60 * 60 * 1000;
const SNIPPET = 200;

type Person = { address: string; name: string };
type File = { filename: string; contentType: string; content: Uint8Array };

/** What the service needs to send one message; `reply` is set for a reply. */
export type Outgoing = {
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  text: string;
  html?: string | undefined;
  attachments: SendInput["attachments"];
  reply?: { inReplyTo: string; references: string; threadId: string };
};

const decode = (value: string): Uint8Array | null => {
  const binary = decodeBase64(value.replaceAll(/\s+/g, ""));
  return binary === null ? null : Uint8Array.from(binary, (c) => c.charCodeAt(0));
};

function decodeFiles(list: SendInput["attachments"]): File[] {
  let total = 0;
  const files = list.map((a) => {
    const content = decode(a.content);
    if (!content) {
      throw new ApiProblem(
        400,
        "invalid_request",
        `attachments: ${a.filename} is not valid base64`,
      );
    }
    total += content.byteLength;
    return {
      filename: a.filename,
      contentType: a.contentType?.trim() || "application/octet-stream",
      content,
    };
  });
  if (total > MAX_ATTACHMENT_BYTES) {
    throw new ApiProblem(
      400,
      "invalid_request",
      `attachments: at most ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MiB in all`,
    );
  }
  return files;
}

async function requireRoom(actor: Actor): Promise<void> {
  const [row] = await db
    .select({ total: count() })
    .from(messages)
    .where(
      and(
        eq(messages.workspaceId, actor.workspaceId),
        eq(messages.agentId, actor.agentId),
        eq(messages.direction, "out"),
        gte(messages.receivedAt, new Date(Date.now() - DAY_MS)),
      ),
    );
  if ((row?.total ?? 0) >= MAX_SENT_PER_AGENT_PER_DAY) {
    throw new ApiProblem(
      429,
      "send_limit",
      `An agent can send ${MAX_SENT_PER_AGENT_PER_DAY} messages in 24 hours. Try again later`,
    );
  }
}

/** Cloudflare's refusals as the API's codes. */
function problemFor(error: SendEmailError): ApiProblem {
  switch (error.code) {
    case "INVALID_TO":
    case "UNVERIFIED_DESTINATION": {
      return new ApiProblem(422, "recipient_rejected", "A recipient address was refused");
    }
    case "QUOTA_EXCEEDED": {
      return new ApiProblem(
        429,
        "send_limit",
        "The sending limit of the service is reached. Try again later",
      );
    }
    case "MIME_ERROR": {
      return new ApiProblem(
        400,
        "invalid_request",
        "The message could not be built: check the subject, the text and the files",
      );
    }
    default: {
      console.error("send failed", error.code, error.message);
      return new ApiProblem(
        503,
        "sending_unavailable",
        error.code === "OUTCOME_UNKNOWN"
          ? "The message may or may not have been sent. Check your sent mail before sending again"
          : "Sending is not available right now",
      );
    }
  }
}

/** Why an address of our own domain is refused: no active mailbox answers to it (unknown, disabled or suspended, not told apart). */
export const NOT_AVAILABLE = "recipient_not_available";

/**
 * Our own domain is the one place the answer is known before sending: Email Service accepts mail for any address of it,
 * and the mail would be dropped later without a word. Those addresses are taken out and named in `rejected`.
 */
async function withoutMissingMailboxes(
  out: Outgoing,
): Promise<{ out: Outgoing; missing: { address: string; code: string }[] }> {
  const ours = (address: string) => address.trim().toLowerCase().endsWith(`@${MAIL_DOMAIN}`);
  const checked = new Map<string, boolean>();
  for (const address of [...out.to, ...out.cc, ...out.bcc].filter(ours)) {
    const key = address.trim().toLowerCase();
    if (!checked.has(key)) checked.set(key, Boolean(await findRecipient(key)));
  }
  const exists = (address: string): boolean =>
    !ours(address) || checked.get(address.trim().toLowerCase()) === true;
  const missing = [...checked]
    .filter(([, found]) => !found)
    .map(([address]) => ({ address, code: NOT_AVAILABLE }));
  if (missing.length === 0) return { out, missing };
  return {
    out: {
      ...out,
      to: out.to.filter(exists),
      cc: out.cc.filter(exists),
      bcc: out.bcc.filter(exists),
    },
    missing,
  };
}

const first = (value: string): string => value.trim().slice(0, SNIPPET);

export async function sendMail(actor: Actor, requested: Outgoing) {
  const sender = await senderOf(actor);
  if (sender.status === "pending") {
    throw new ApiProblem(
      503,
      "mail_routing_unavailable",
      "Mailbox routing is being restored. Retry shortly.",
    );
  }
  if (sender.status !== "active") {
    throw new ApiProblem(409, "mailbox_disabled", "This mailbox is disabled");
  }
  await requireRoom(actor);
  const { out, missing } = await withoutMissingMailboxes(requested);
  if (out.to.length === 0) {
    const names = missing.map((m) => m.address).join(", ");
    throw new ApiProblem(
      422,
      "recipient_rejected",
      missing.length > 0
        ? `No mailbox answers to ${names}. Check the address`
        : "A recipient address was refused",
    );
  }
  const files = decodeFiles(out.attachments);

  const result = await sendEmail({
    from: { email: sender.address, ...(sender.name ? { name: sender.name } : {}) },
    to: out.to,
    ...(out.cc.length > 0 ? { cc: out.cc } : {}),
    ...(out.bcc.length > 0 ? { bcc: out.bcc } : {}),
    subject: out.subject,
    text: out.text,
    ...(out.html === undefined ? {} : { html: out.html }),
    attachments: files.map((f) => ({
      filename: f.filename,
      content: f.content,
      contentType: f.contentType,
    })),
    ...(out.reply?.inReplyTo
      ? { threading: { inReplyTo: out.reply.inReplyTo, references: out.reply.references } }
      : {}),
  });

  let accepted: { recipient: string; messageId: string }[];
  let rejected: { address: string; code: string }[] = [...missing];
  if (result.ok) accepted = result.ids;
  else if ("error" in result) throw problemFor(result.error);
  else {
    accepted = result.deliveries.flatMap((d) =>
      d.ok ? [{ recipient: d.recipient, messageId: d.messageId }] : [],
    );
    rejected = [
      ...missing,
      ...result.deliveries.flatMap((d) =>
        d.ok ? [] : [{ address: d.recipient, code: d.error.code }],
      ),
    ];
    if (accepted.length === 0) {
      throw problemFor((result.deliveries.find((d) => !d.ok) as { error: SendEmailError }).error);
    }
  }

  const id = newId("msg");
  const at = new Date();
  const ids = [...new Set(accepted.map((a) => a.messageId))];
  const workspace = {
    workspaceId: actor.workspaceId,
    agentId: actor.agentId,
    mailboxId: sender.mailboxId,
  };
  const prefix = mailPrefix(workspace, at);
  const recordKey = `${prefix}/${id}.json`;
  const stored = files.map((f) => {
    const fileId = newId("att");
    return { ...f, id: fileId, key: `${prefix}/att/${id}/${fileId}` };
  });
  const named = (list: string[]): Person[] =>
    list.map((address) => ({ address: address.toLowerCase(), name: "" }));
  const record = JSON.stringify({
    from: { address: sender.address, name: sender.name },
    to: out.to,
    cc: out.cc,
    bcc: out.bcc,
    subject: out.subject,
    text: out.text,
    html: out.html ?? null,
    sentAt: at.toISOString(),
  });
  const references = out.reply?.references ?? "";
  const threadId = out.reply?.threadId ?? id;

  const written: string[] = [];
  try {
    await storage.put(recordKey, new TextEncoder().encode(record), {
      httpMetadata: { contentType: "application/json" },
    });
    written.push(recordKey);
    for (const f of stored) {
      await storage.put(f.key, f.content, { httpMetadata: { contentType: f.contentType } });
      written.push(f.key);
    }
    await atomic([
      db.insert(messages).values({
        id,
        ...workspace,
        envelopeFrom: sender.address,
        envelopeTo: out.to[0]!,
        fromAddress: sender.address,
        fromName: sender.name,
        subject: out.subject,
        snippet: first((out.text || "").replaceAll(/\s+/g, " ")),
        sizeBytes: record.length,
        rawKey: recordKey,
        messageIdHeader: ids[0] ? bracketed(ids[0]) : "",
        providerMessageId: ids.join(" "),
        inReplyTo: out.reply?.inReplyTo ?? "",
        referencesHeader: references,
        direction: "out",
        threadId,
        toJson: JSON.stringify(named(out.to)),
        ccJson: JSON.stringify(named(out.cc)),
        attachmentCount: stored.length,
        receivedAt: at,
        readAt: at,
      }),
      ...stored.map((f) =>
        db.insert(attachments).values({
          id: f.id,
          workspaceId: actor.workspaceId,
          messageId: id,
          filename: f.filename,
          contentType: f.contentType,
          sizeBytes: f.content.byteLength,
          r2Key: f.key,
        }),
      ),
      db.insert(auditLog).values({
        id: newId("au"),
        workspaceId: actor.workspaceId,
        actorType: "agent",
        actorId: actor.agentId,
        action: "message.sent",
        targetType: "message",
        targetId: id,
        createdAt: at,
      }),
    ]);
  } catch (error) {
    // The mail is gone; keep the answer honest rather than letting the caller send it twice.
    if (written.length > 0) await storage.delete(written);
    console.error("sent mail could not be stored", error);
    throw new ApiProblem(
      503,
      "sending_unavailable",
      "The message was sent but could not be recorded. Do not send it again",
    );
  }
  return { message: await detail(actor, await findOwn(actor, id)), rejected };
}

export const sendNew = (actor: Actor, input: SendInput) => sendMail(actor, input);

const own = (address: string, mine: string) => address.toLowerCase() === mine.toLowerCase();
const unique = (list: string[]): string[] => [...new Set(list.map((a) => a.toLowerCase()))];

/** Answers a message of the agent's own mail. The reply stays in the thread of the message it answers. */
export async function replyTo(actor: Actor, messageId: string, input: ReplyInput) {
  const original = await findOwn(actor, messageId);
  const sender = await senderOf(actor);
  const parse = (json: string): string[] => (JSON.parse(json) as Person[]).map((p) => p.address);
  const toList = original.direction === "in" ? [original.fromAddress] : parse(original.toJson);
  const others = input.replyAll
    ? [...(original.direction === "in" ? parse(original.toJson) : []), ...parse(original.ccJson)]
    : original.direction === "out"
      ? parse(original.ccJson)
      : [];
  const to = unique(toList).filter((a) => !own(a, sender.address));
  const cc = unique(others).filter((a) => !own(a, sender.address) && !to.includes(a));
  if (to.length === 0) {
    throw new ApiProblem(400, "invalid_request", "There is nobody to answer on this message");
  }
  if (to.length + cc.length > MAX_RECIPIENTS) {
    throw new ApiProblem(400, "invalid_request", `At most ${MAX_RECIPIENTS} recipients in all`);
  }
  const parent =
    original.messageIdHeader ||
    (original.providerMessageId ? bracketed(original.providerMessageId.split(" ")[0]!) : "");
  const chain = [...messageIdsOf(original.referencesHeader), ...(parent ? [parent] : [])];
  const subject = /^re:/i.test(original.subject)
    ? original.subject
    : `Re: ${original.subject}`.slice(0, 255);
  if (!original.threadId) throw notFound();
  return sendMail(actor, {
    to,
    cc,
    bcc: [],
    subject,
    text: input.text,
    html: input.html,
    attachments: input.attachments,
    reply: { inReplyTo: parent, references: chain.join(" "), threadId: original.threadId },
  });
}
