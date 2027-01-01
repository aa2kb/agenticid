import { agents, apiKeys, auditLog, mailboxes } from "@schema";
import { db } from "void/db";

type Snapshot = {
  agents: (typeof agents.$inferSelect)[];
  mailboxes: (typeof mailboxes.$inferSelect)[];
  keys: Omit<typeof apiKeys.$inferSelect, "lastUsedAt">[];
  audit: number;
};

/** Everything a refused request could have changed. */
export const state = async (): Promise<Snapshot> => ({
  agents: await db.select().from(agents),
  mailboxes: await db.select().from(mailboxes),
  keys: (await db.select().from(apiKeys).orderBy(apiKeys.id)).map(
    ({ lastUsedAt: _used, ...key }) => key,
  ),
  audit: (await db.select().from(auditLog)).length,
});
