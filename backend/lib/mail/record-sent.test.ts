import { messages } from "@schema";
import { expect, it, vi } from "vitest";
import { db } from "void/db";
import { storage } from "void/storage";

import { newWorld } from "../../tests/support/new-world";
import { storedKeys } from "../../tests/support/stored-files";
import type { Actor } from "../keys/actor";
import { recordSent } from "./record-sent";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());
vi.mock("void/storage", async () =>
  (await import("../../tests/support/storage")).voidStorageMock(),
);

const actor: Actor = {
  workspaceId: "ws_1",
  workspaceSlug: "one",
  mailDomain: "mail.agenticid.cloud",
  agentId: "ag_1",
  keyId: "key_1",
  scopes: [],
};

const sent = {
  sender: {
    address: "ann@example.com",
    name: "Ann",
    mailboxId: "mb_1",
    status: "active" as const,
  },
  out: { to: ["b@example.com"], cc: [], bcc: [], subject: "Hi", text: "Text", attachments: [] },
  files: [{ filename: "a", contentType: "text/plain", content: new Uint8Array([1]) }],
  messageIds: ["m1@host"],
};

it("says that the mail went out when it cannot be recorded, and keeps nothing of it", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(db, "transaction").mockRejectedValueOnce(new Error("private detail"));
  await expect(recordSent(actor, sent)).rejects.toMatchObject({
    status: 503,
    code: "sending_unavailable",
    message: "The message was sent but could not be recorded. Do not send it again",
  });
  expect(await storedKeys()).toEqual([]);
  expect(await db.select().from(messages)).toEqual([]);
  expect(log).toHaveBeenCalledWith(expect.stringContaining("sent mail could not be stored"));
  expect(log).not.toHaveBeenCalledWith(expect.stringContaining("private detail"));
});

it("counts the size of the record in bytes, not characters", async () => {
  const { ann, workspaceId } = await newWorld();
  const sender = { ...sent.sender, mailboxId: `mb_${ann.id}` };
  const out = { ...sent.out, text: "Grüße 👋" };
  await recordSent({ ...actor, workspaceId, agentId: ann.id }, { ...sent, sender, out, files: [] });
  const [key = ""] = await storedKeys();
  const stored = await storage.get(key);
  const [row] = await db.select({ size: messages.sizeBytes }).from(messages);
  expect(row?.size).toBe((await stored?.arrayBuffer())?.byteLength);
});
