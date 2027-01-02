import { attachments, messages } from "@schema";
import { expect, it, vi } from "vitest";
import { db } from "void/db";
import { storage } from "void/storage";

import { newWorld } from "../../tests/support/new-world";
import { uniqueName } from "../../tests/support/unique-name";
import { attachmentDownload } from "./attachment-download";
import { rawMessageDownload } from "./raw-message-download";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());
vi.mock("void/storage", async () =>
  (await import("../../tests/support/storage")).voidStorageMock(),
);

type Stored = { workspaceId: string; id: string; fileId: string };

/** A message of Ann's with one file, both stored. */
async function addMessage(direction: "in" | "out"): Promise<Stored> {
  const { workspaceId, ann } = await newWorld();
  const id = uniqueName("msg_");
  const fileId = uniqueName("att_");
  await db.insert(messages).values({
    id,
    workspaceId,
    agentId: ann.id,
    mailboxId: `mb_${ann.id}`,
    direction,
    envelopeFrom: "a@example.com",
    envelopeTo: "b@example.com",
    fromAddress: "a@example.com",
    sizeBytes: 1,
    rawKey: id,
    receivedAt: new Date(),
  });
  const file = { filename: "a.html", contentType: "text/html", sizeBytes: 1, r2Key: fileId };
  await db.insert(attachments).values({ id: fileId, workspaceId, messageId: id, ...file });
  for (const key of [id, fileId]) await storage.put(key, new TextEncoder().encode(key));
  return { workspaceId, id, fileId };
}

it("serves a file only to its own workspace, and only as part of its own message", async () => {
  const mine = await addMessage("in");
  const other = await addMessage("in");
  const response = await attachmentDownload(mine.workspaceId, mine.id, mine.fileId);
  expect(await response?.text()).toBe(mine.fileId);
  expect(response?.headers.get("content-type")).toBe("application/octet-stream");
  expect(await attachmentDownload(other.workspaceId, mine.id, mine.fileId)).toBeNull();
  expect(await attachmentDownload(mine.workspaceId, other.id, mine.fileId)).toBeNull();
});

it("serves the original of received mail only, and only to its own workspace", async () => {
  const received = await addMessage("in");
  const sent = await addMessage("out");
  const response = await rawMessageDownload(received.workspaceId, received.id);
  expect(await response?.text()).toBe(received.id);
  expect(response?.headers.get("content-disposition")).toContain(`${received.id}.eml`);
  expect(await rawMessageDownload(sent.workspaceId, received.id)).toBeNull();
  expect(await rawMessageDownload(sent.workspaceId, sent.id)).toBeNull();
});
