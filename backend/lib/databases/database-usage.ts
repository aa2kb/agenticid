import type { Who } from "./access";
import { openDatabase } from "./open-database";
import { refreshUsage } from "./refresh-usage";
import type { Usage } from "./usage-of";

/** The storage the database uses. Re-measures when the last measurement is older than a minute; says so when Cloudflare cannot answer. */
export async function databaseUsage(
  who: Who,
  databaseId: string,
  options: { force?: boolean } = {},
): Promise<Usage> {
  const { instance } = await openDatabase(who, databaseId);
  return refreshUsage(instance, options);
}
