import { notFound } from "../api/not-found";
import type { Who } from "./access";
import { describeDatabases } from "./describe-databases";
import type { DatabaseInfo } from "./describe-databases";
import { openDatabase } from "./open-database";

/** One database the caller may see, as the API shows it. */
export async function databaseInfo(
  who: Who,
  databaseId: string,
  options: { allowArchived?: boolean } = {},
): Promise<DatabaseInfo> {
  const { database } = await openDatabase(who, databaseId, options);
  const [info] = await describeDatabases(who, [database]);
  if (!info) throw notFound();
  return info;
}
