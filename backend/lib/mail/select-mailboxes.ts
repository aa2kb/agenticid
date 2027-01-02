import { mailboxes } from "@schema";
import type { SQL } from "void/db";

import { db } from "@/server/database";

/** What routing needs to know about a mailbox. */
export type MailboxRow = Pick<typeof mailboxes.$inferSelect, "id" | "address" | "status">;

/** The mailboxes that match, or all of them. */
export async function selectMailboxes(where?: SQL): Promise<MailboxRow[]> {
  const columns = { id: mailboxes.id, address: mailboxes.address, status: mailboxes.status };
  return db.select(columns).from(mailboxes).where(where);
}
