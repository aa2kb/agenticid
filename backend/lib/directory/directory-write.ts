import { sql } from "void/db";

import { db } from "@/server/database";

/** The transaction every identity change runs in. */
export type DirectoryTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Serialize identity mutations, including an email moving between two IDs.
 * Never wait on Clerk inside the lock.
 */
export async function directoryWrite<T>(fn: (tx: DirectoryTx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('agenticid-clerk-directory'))`);
    return fn(tx);
  });
}
