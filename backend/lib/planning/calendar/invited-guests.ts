import { agents, mailboxes } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import { invalidField } from "../invalid-field";
import { cleanGuests } from "./clean-guests";

/** A guest by address, and the agent it belongs to when the address is a mailbox of this workspace. */
export type InvitedGuest = { email: string; agentId: string | null };
type Organizer = { workspaceId: string; agentId: string };

/** The addresses that belong to the agent itself. */
async function ownAddresses({ workspaceId, agentId }: Organizer): Promise<Set<string>> {
  const own = await db
    .select({ address: mailboxes.address })
    .from(mailboxes)
    .where(and(eq(mailboxes.workspaceId, workspaceId), eq(mailboxes.agentId, agentId)));
  return new Set(own.map((mailbox) => mailbox.address));
}

/** The agent each address belongs to in this workspace (active agents only). */
async function agentsByAddress(
  workspaceId: string,
  emails: string[],
): Promise<ReadonlyMap<string, string>> {
  if (emails.length === 0) return new Map();
  const found = await db
    .select({ address: mailboxes.address, agentId: mailboxes.agentId })
    .from(mailboxes)
    .innerJoin(
      agents,
      and(eq(agents.workspaceId, mailboxes.workspaceId), eq(agents.id, mailboxes.agentId)),
    )
    .where(
      and(
        eq(mailboxes.workspaceId, workspaceId),
        inArray(mailboxes.address, emails),
        eq(agents.status, "active"),
      ),
    );
  return new Map(found.map(({ address, agentId }) => [address, agentId]));
}

/** The guests behind the addresses that were sent; 400 for a bad address and for the organizer's own. */
export async function invitedGuests(
  organizer: Organizer,
  addresses: string[],
): Promise<InvitedGuest[]> {
  const emails = cleanGuests(addresses);
  const own = await ownAddresses(organizer);
  if (emails.some((email) => own.has(email))) {
    throw invalidField("guests", "You are the organizer: leave your own address out");
  }
  const known = await agentsByAddress(organizer.workspaceId, emails);
  return emails.map((email) => ({ email, agentId: known.get(email) ?? null }));
}
