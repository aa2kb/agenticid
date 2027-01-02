import { notFound } from "../api/not-found";
import type { Who } from "./access";
import type { GrantInfo, GrantTarget } from "./grant-info";
import { listGrants } from "./list-grants";

/** One grant on a database. Only an Owner may ask. */
export async function getGrant(
  who: Who,
  { databaseId, grant: grantId }: GrantTarget,
): Promise<GrantInfo> {
  const grants = await listGrants(who, databaseId);
  const grant = grants.find(({ id }) => id === grantId);
  if (!grant) throw notFound();
  return grant;
}
