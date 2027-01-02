import { ApiProblemError } from "../api/problem";
import { can } from "./access";
import type { Opened, Who } from "./access";
import { openDatabase } from "./open-database";

/** Opens a database for a change only an Owner may make. `change` ends the refusal, such as "archive the database". */
export async function openAsOwner(who: Who, databaseId: string, change: string): Promise<Opened> {
  const opened = await openDatabase(who, databaseId);
  if (can.manage(opened.role)) return opened;
  throw new ApiProblemError(403, "forbidden", `Only an owner can ${change}`);
}
