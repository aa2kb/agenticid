import { messages } from "@schema";
import { expect, it, vi } from "vitest";
import { db } from "void/db";

import { newWorld } from "../../tests/support/new-world";
import { uniqueName } from "../../tests/support/unique-name";
import { findThreadId } from "./find-thread-id";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

type Owner = { workspaceId: string; agentId: string };
type Ids = { messageIdHeader?: string; providerMessageId?: string };

async function addMail(owner: Owner, threadId: string, ids: Ids): Promise<void> {
  const id = uniqueName("msg_");
  await db.insert(messages).values({
    ...owner,
    ...ids,
    id,
    threadId,
    mailboxId: `mb_${owner.agentId}`,
    envelopeFrom: "a@example.com",
    envelopeTo: "b@example.com",
    fromAddress: "a@example.com",
    sizeBytes: 1,
    rawKey: id,
    receivedAt: new Date(),
  });
}

it("follows In-Reply-To first, then the newest reference", async () => {
  const { workspaceId, ann } = await newWorld();
  const owner = { workspaceId, agentId: ann.id };
  await addMail(owner, "old", { messageIdHeader: "<old@example.com>" });
  await addMail(owner, "new", { messageIdHeader: "<new@example.com>" });
  const referencesHeader = "<old@example.com> <new@example.com>";
  expect(await findThreadId(owner, { inReplyTo: "<old@example.com>", referencesHeader })).toBe(
    "old",
  );
  expect(await findThreadId(owner, { inReplyTo: "", referencesHeader })).toBe("new");
});

it("finds a sent message by any whole id the service gave it", async () => {
  const { workspaceId, ann } = await newWorld();
  const owner = { workspaceId, agentId: ann.id };
  await addMail(owner, "sent", { providerMessageId: "one@host two@host" });
  const answering = async (inReplyTo: string): Promise<string | null> =>
    findThreadId(owner, { inReplyTo, referencesHeader: "" });
  expect(await answering("<two@host>")).toBe("sent");
  expect(await answering("<wo@host>")).toBeNull();
  expect(await answering("two@host")).toBeNull();
});

it("never joins the thread of another agent or another workspace", async () => {
  const world = await newWorld();
  const other = await newWorld();
  const ids = { messageIdHeader: "<secret@example.com>" };
  await addMail({ workspaceId: world.workspaceId, agentId: world.bob.id }, "bob", ids);
  await addMail({ workspaceId: other.workspaceId, agentId: other.ann.id }, "other", ids);
  const owner = { workspaceId: world.workspaceId, agentId: world.ann.id };
  const answered = { inReplyTo: "<secret@example.com>", referencesHeader: "" };
  expect(await findThreadId(owner, answered)).toBeNull();
});
