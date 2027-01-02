import { agents, mailboxes, workspaces } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

export type Recipient = {
  workspaceId: string;
  agentId: string;
  mailboxId: string;
};

/**
 * Who an address belongs to. Looked up in the database only (never derived from the subdomain), and only when the mailbox, its
 * agent and its workspace are all active. Undefined otherwise, without saying why.
 */
export async function findRecipient(address: string): Promise<Recipient | undefined> {
  const rows = await db
    .select({
      workspaceId: mailboxes.workspaceId,
      agentId: mailboxes.agentId,
      mailboxId: mailboxes.id,
    })
    .from(mailboxes)
    .innerJoin(
      agents,
      and(eq(agents.workspaceId, mailboxes.workspaceId), eq(agents.id, mailboxes.agentId)),
    )
    .innerJoin(workspaces, eq(workspaces.id, mailboxes.workspaceId))
    .where(
      and(
        eq(mailboxes.address, address.trim().toLowerCase()),
        eq(mailboxes.status, "active"),
        eq(agents.status, "active"),
        eq(workspaces.status, "active"),
      ),
    )
    .limit(1);
  return rows[0];
}
