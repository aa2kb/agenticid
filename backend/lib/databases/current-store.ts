/** The store this deployment is configured for. Tests replace this module's function (tests/support/stores.ts). */
import { databaseInstances } from "@schema";
import { eq } from "void/db";
import { env } from "void/env";

import { db } from "@/server/database";

import { restStore } from "./customer-d1";
import { isCustomerInstance } from "./customer-instance";
import type { DatabaseStore } from "./store";

/** Whether a D1 UUID belongs to a database AgenticID created for a customer: no other database is ever opened. */
async function isKnownInstance(uuid: string): Promise<boolean> {
  const [row] = await db
    .select({
      instanceUuid: databaseInstances.instanceUuid,
      physicalName: databaseInstances.physicalName,
    })
    .from(databaseInstances)
    .where(eq(databaseInstances.d1Uuid, uuid))
    .limit(1);
  return row !== undefined && isCustomerInstance(row);
}

/** The REST store, or null when this deployment has no D1 account and token. */
export function databaseStore(): DatabaseStore | null {
  if (!env.D1_ACCOUNT_ID || !env.D1_API_TOKEN) return null;
  return restStore({ account: env.D1_ACCOUNT_ID, token: env.D1_API_TOKEN }, isKnownInstance);
}
