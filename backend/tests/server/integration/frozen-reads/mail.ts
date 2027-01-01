import { messages, attachments, apiKeys, repoTokens } from "@schema";
import { db } from "void/db";
import { storage } from "void/storage";

/** Include raw mail and one downloadable attachment in the read inventory. */
export async function seedMail(
  workspaceId: string,
  agentId: string,
): Promise<{ message: string; attachmentId: string }> {
  const message = "msg_read";
  const attachmentId = "att_read";
  await db.insert(messages).values({
    id: message,
    workspaceId,
    agentId,
    mailboxId: `mb_${agentId}`,
    threadId: message,
    envelopeFrom: "sender@example.com",
    envelopeTo: "boss@example.com",
    fromAddress: "sender@example.com",
    subject: "Invoice",
    sizeBytes: 5,
    rawKey: "mail",
    attachmentCount: 1,
    receivedAt: new Date(),
  });
  await db.insert(attachments).values({
    id: attachmentId,
    workspaceId,
    messageId: message,
    filename: "hello.txt",
    contentType: "text/plain",
    sizeBytes: 5,
    r2Key: "file",
  });
  await storage.put("file", new TextEncoder().encode("hello"));
  await storage.put("mail", new TextEncoder().encode("Subject: Invoice\r\n\r\nhello"));
  await db.update(apiKeys).set({ lastUsedAt: null });
  await db.update(repoTokens).set({ lastUsedAt: null });

  return { message, attachmentId };
}
