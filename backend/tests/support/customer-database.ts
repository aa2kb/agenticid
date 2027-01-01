import { databaseInstances } from "@schema";
import { db, eq } from "void/db";

/** The ID of the D1 database that holds a customer's database. */
export async function customerD1(databaseId: string): Promise<string> {
  const [instance] = await db
    .select({ uuid: databaseInstances.d1Uuid })
    .from(databaseInstances)
    .where(eq(databaseInstances.databaseId, databaseId));
  if (instance?.uuid === undefined || instance.uuid === null) {
    throw new Error(`${databaseId} has no D1 database`);
  }
  return instance.uuid;
}
