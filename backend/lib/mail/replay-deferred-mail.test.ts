import { mailboxes, messages } from "@schema";
import { beforeEach, expect, it, vi } from "vitest";
import { db, eq } from "void/db";
import { storage } from "void/storage";

import { newWorld } from "../../tests/support/new-world";
import { storedKeys } from "../../tests/support/stored-files";
import { deferMail } from "./defer-mail";
import { DEFERRED_PREFIX } from "./deferred-prefix";
import { replayDeferredMail } from "./replay-deferred-mail";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());
vi.mock("void/storage", async () =>
  (await import("../../tests/support/storage")).voidStorageMock(),
);

const raw = new TextEncoder().encode(
  "From: a@example.com\r\nSubject: Hello\r\n\r\nText\r\n",
).buffer;

/** A delivery to Ann that was kept, and where it is. */
async function keepDelivery(): Promise<{ id: string; key: string; to: string; bob: string }> {
  const { workspaceId, suffix, ann, bob } = await newWorld();
  const to = `ann.${suffix}-co@mail.agenticid.cloud`;
  const recipient = { workspaceId, agentId: ann.id, mailboxId: `mb_${ann.id}` };
  const id = await deferMail(recipient, { from: "a@example.com", to }, raw);
  return { id, key: DEFERRED_PREFIX + id, to, bob: `mb_${bob.id}` };
}

beforeEach(async () => {
  await storage.delete(await storedKeys());
});

it("stores the message under the id it was given, then removes the kept copy", async () => {
  const { id, key } = await keepDelivery();
  await replayDeferredMail(key);
  const rows = await db.select().from(messages).where(eq(messages.id, id));
  expect(rows).toMatchObject([{ subject: "Hello", threadId: id }]);
  expect(await storedKeys()).toEqual([rows[0]?.rawKey]);
});

it("does nothing for a delivery that is gone", async () => {
  await expect(replayDeferredMail(`${DEFERRED_PREFIX}msg_gone`)).resolves.toBeUndefined();
});

it("keeps a delivery whose address is gone or belongs to another mailbox by now", async () => {
  const { id, key, to, bob } = await keepDelivery();
  await db
    .update(mailboxes)
    .set({ address: `old-${to}` })
    .where(eq(mailboxes.address, to));
  await expect(replayDeferredMail(key)).rejects.toThrow("Delivery needs recipient review");
  await db.update(mailboxes).set({ address: to }).where(eq(mailboxes.id, bob));
  await expect(replayDeferredMail(key)).rejects.toThrow("Delivery needs recipient review");
  expect(await storedKeys()).toEqual([key]);
  expect(await db.select().from(messages).where(eq(messages.id, id))).toEqual([]);
});

it("keeps a delivery whose message is another mailbox's", async () => {
  const { id, key } = await keepDelivery();
  const kept = await storage.get(key);
  const bytes = (await kept?.arrayBuffer()) ?? new ArrayBuffer(0);
  await replayDeferredMail(key);
  const line = new TextDecoder().decode(bytes).replace(/"mailboxId":"[^"]+"/, '"mailboxId":"mb_x"');
  await storage.put(key, new TextEncoder().encode(line));
  await expect(replayDeferredMail(key)).rejects.toThrow("Delivery owner changed");
  expect(await storedKeys()).toContain(key);
  expect(await db.select().from(messages).where(eq(messages.id, id))).toHaveLength(1);
});
