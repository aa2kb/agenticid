import { agents, workspaces, mailboxes, messages, attachments, auditLog } from "@schema";
import { db } from "void/db";
import { storage } from "void/storage";

/** Stable inbox timestamps for the test workspaces. */
export function created(): Date {
  return new Date("2026-12-08T10:00:00Z");
}

/** Create a workspace, its mailbox and one downloadable message. */
export async function seed(slug: string): Promise<void> {
  const createdAt = created();
  const workspaceId = `ws_${slug}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug,
    name: `Name ${slug}`,
    clerkOrgId: `org_${slug}`,
    mailDomain: "mail.agenticid.cloud",
    createdAt,
  });
  await db.insert(agents).values({
    id: `ag_${slug}`,
    workspaceId,
    slug: `bot-${slug}`,
    displayName: `Bot ${slug}`,
    createdAt,
  });
  await db.insert(mailboxes).values({
    id: `mb_${slug}`,
    workspaceId,
    agentId: `ag_${slug}`,
    address: `bot-${slug}.${slug}@mail.agenticid.cloud`,
    createdAt,
  });
  await seedMessage(slug, workspaceId);
}
async function seedMessage(slug: string, workspaceId: string): Promise<void> {
  const createdAt = created();
  await db.insert(messages).values({
    id: `msg_${slug}`,
    workspaceId,
    agentId: `ag_${slug}`,
    mailboxId: `mb_${slug}`,
    envelopeFrom: "sender@example.com",
    envelopeTo: `bot-${slug}.${slug}@mail.agenticid.cloud`,
    fromAddress: "sender@example.com",
    subject: `Secret ${slug}`,
    sizeBytes: 10,
    rawKey: `raw/${slug}.eml`,
    attachmentCount: 1,
    receivedAt: createdAt,
  });
  await db.insert(attachments).values({
    id: `att_${slug}`,
    workspaceId,
    messageId: `msg_${slug}`,
    filename: 'invoice "x".html',
    contentType: "text/html",
    sizeBytes: 5,
    r2Key: `att/${slug}`,
  });
  await db.insert(auditLog).values({
    id: `au_${slug}`,
    workspaceId,
    actorType: "system",
    action: "message.received",
    targetType: "message",
    targetId: `msg_${slug}`,
    createdAt,
  });
  await storage.put(
    `raw/${slug}.eml`,
    new TextEncoder().encode(`Subject: Secret ${slug}\r\n\r\nBody of ${slug}.\r\n`),
  );
  await storage.put(`att/${slug}`, new TextEncoder().encode(`<b>${slug}</b>`));
}
