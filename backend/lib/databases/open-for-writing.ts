import type { Who } from "./access";
import { openDatabase } from "./open-database";
import type { Ready } from "./ready";
import { ready } from "./ready";
import { requireRole } from "./require-role";

/** Opens a database to change its rows, which takes the Editor role. `action` opens the refusal, such as "Adding rows". */
export async function openForWriting(who: Who, databaseId: string, action: string): Promise<Ready> {
  const opened = await openDatabase(who, databaseId);
  requireRole(opened.role, "editor", action);
  return ready(opened);
}
