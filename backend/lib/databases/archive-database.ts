import type { Who } from "./access";
import { databaseInfo } from "./database-info";
import type { DatabaseInfo } from "./describe-databases";
import { openAsOwner } from "./open-as-owner";
import { saveDatabase } from "./save-database";

/** Archiving hides the database from lists and blocks access; every record and its history stay in D1. */
export async function archiveDatabase(who: Who, databaseId: string): Promise<DatabaseInfo> {
  const { database } = await openAsOwner(who, databaseId, "archive the database");
  const set = { status: "archived", archivedAt: new Date() } as const;
  await saveDatabase(who, database, { action: "database.archived", set });
  return databaseInfo(who, database.id, { allowArchived: true });
}
