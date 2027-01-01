import { messages } from "@schema";
import { db } from "void/db";

import type { World } from "../../../support/teams-world";

/** Seed the same incoming message in the activity and visibility scenarios. */
export async function seedMessage(world: World): Promise<void> {
  const at = new Date("2026-12-09T10:00:00Z");
  await db.insert(messages).values({
    id: `msg_${world.suffix}`,
    workspaceId: world.workspaceId,
    agentId: world.ann.id,
    mailboxId: `mb_${world.ann.id}`,
    envelopeFrom: "x@example.com",
    envelopeTo: "ann@x",
    fromAddress: "x@example.com",
    fromName: "Xavier",
    subject: "Invoice 1042",
    snippet: "Please pay",
    sizeBytes: 10,
    rawKey: `raw_${world.suffix}`,
    receivedAt: at,
  });
}
