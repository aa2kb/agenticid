import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

/** Rebind each unexecuted Drizzle statement to one checked-out connection, in order. */
export async function atomic(statements: readonly SQLWrapper[]): Promise<void> {
  await db.transaction(async (tx) => {
    for (const statement of statements) await tx.execute(statement.getSQL());
  });
}
