import { ApiProblemError } from "../api/problem";
import { can } from "./access";
import type { Who } from "./access";
import { databaseInfo } from "./database-info";
import type { DatabaseInfo } from "./describe-databases";
import { openDatabase } from "./open-database";
import { provision } from "./provision";

/** Retries provisioning of a database whose D1 is `provisioning` or `failed` (owner or editor). */
export async function retryProvision(who: Who, databaseId: string): Promise<DatabaseInfo> {
  const opened = await openDatabase(who, databaseId);
  if (!can.write(opened.role)) {
    throw new ApiProblemError(403, "forbidden", "Only an owner or an editor can do that");
  }
  await provision(opened.instance);
  return databaseInfo(who, databaseId);
}
