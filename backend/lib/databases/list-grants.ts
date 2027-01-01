import type { Who } from "./access";
import type { GrantInfo } from "./grant-info";
import { loadGrants } from "./load-grants";
import { openSharing } from "./open-sharing";
import { presentGrants } from "./present-grants";

/** Who has access to a database, oldest grant first. Only an Owner may ask. */
export async function listGrants(who: Who, databaseId: string): Promise<GrantInfo[]> {
  const database = await openSharing(who, databaseId);
  return presentGrants(who, await loadGrants(database));
}
