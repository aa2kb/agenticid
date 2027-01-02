import { mailboxes } from "@schema";
import { expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { newWorld } from "../../tests/support/new-world";
import type { Actor } from "../keys/actor";
import { requireActiveSender } from "./require-active-sender";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

async function ann(): Promise<Actor> {
  const world = await newWorld();
  const { workspaceId, suffix } = world;
  return {
    workspaceId,
    workspaceSlug: `${suffix}-co`,
    mailDomain: "mail.agenticid.cloud",
    agentId: world.ann.id,
    keyId: `key_${world.ann.id}`,
    scopes: [],
  };
}

it("gives the agent's own address and name", async () => {
  const actor = await ann();
  expect(await requireActiveSender(actor)).toMatchObject({
    address: `ann.${actor.workspaceSlug}@mail.agenticid.cloud`,
    name: "Ann",
    status: "active",
  });
});

it.each([
  ["pending", 503, "mail_routing_unavailable"],
  ["disabled", 409, "mailbox_disabled"],
] as const)("refuses a %s mailbox with %i %s", async (mailboxStatus, status, code) => {
  const actor = await ann();
  await db
    .update(mailboxes)
    .set({ status: mailboxStatus })
    .where(eq(mailboxes.agentId, actor.agentId));
  await expect(requireActiveSender(actor)).rejects.toMatchObject({ status, code });
});

it("answers not found for an agent of another workspace", async () => {
  const actor = await ann();
  const { agentId } = await ann();
  await expect(requireActiveSender({ ...actor, agentId })).rejects.toMatchObject({ status: 404 });
});
