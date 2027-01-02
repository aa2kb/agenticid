import { agents, mailboxes } from "@schema";
import { and, asc, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import type { Actor } from "../keys/actor";

export type Sender = {
  address: string;
  name: string;
  mailboxId: string;
  status: (typeof mailboxes.$inferSelect)["status"];
};

/** The agent's own address and name, the From of everything it sends. Never the agent an admin reads. */
export async function senderOf(actor: Actor): Promise<Sender> {
  const [row] = await db
    .select({
      address: mailboxes.address,
      name: agents.displayName,
      mailboxId: mailboxes.id,
      status: mailboxes.status,
    })
    .from(mailboxes)
    .innerJoin(
      agents,
      and(eq(agents.workspaceId, mailboxes.workspaceId), eq(agents.id, mailboxes.agentId)),
    )
    .where(and(eq(mailboxes.workspaceId, actor.workspaceId), eq(mailboxes.agentId, actor.agentId)))
    .orderBy(asc(mailboxes.createdAt))
    .limit(1);
  if (!row) throw notFound();
  return row;
}
