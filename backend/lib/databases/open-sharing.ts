import type { DatabaseRow, Who } from "./access";
import { openDatabase } from "./open-database";
import { requireRole } from "./require-role";

/** Opens a database to see or change who has access, which only an Owner may. */
export async function openSharing(who: Who, databaseId: string): Promise<DatabaseRow> {
  const { database, role } = await openDatabase(who, databaseId);
  requireRole(role, "owner", "Managing who has access");
  return database;
}
