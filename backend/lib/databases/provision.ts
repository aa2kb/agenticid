import { databaseInstances } from "@schema";
import { and, eq, isNull, ne, sql } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";
import { logFailure } from "../log-failure";
import type { InstanceRow } from "./access";
import { configuredStore } from "./configured-store";
import { isCustomerInstance } from "./customer-instance";
import { errorText } from "./error-text";
import { INSTALL } from "./install";
import type { DatabaseStore } from "./store";

const notReady = (message: string): ApiProblemError =>
  new ApiProblemError(503, "database_not_ready", message);

/** Changes the mapping row unless another attempt already marked it ready. */
async function updateUnready(
  instance: InstanceRow,
  change: Parameters<ReturnType<typeof db.update<typeof databaseInstances>>["set"]>[0],
): Promise<void> {
  await db
    .update(databaseInstances)
    .set({ ...change, updatedAt: new Date() })
    .where(and(eq(databaseInstances.id, instance.id), ne(databaseInstances.status, "ready")));
}

/** The D1 database under the stored name: the one an earlier attempt made, or a new one. */
async function ensureD1(store: DatabaseStore, instance: InstanceRow): Promise<string> {
  if (instance.d1Uuid) return instance.d1Uuid;
  const { uuid } = await store.create(instance.physicalName);
  await db
    .update(databaseInstances)
    .set({ d1Uuid: uuid, updatedAt: new Date() })
    .where(and(eq(databaseInstances.id, instance.id), isNull(databaseInstances.d1Uuid)));
  return uuid;
}

async function install(store: DatabaseStore, instance: InstanceRow): Promise<string> {
  try {
    const uuid = await ensureD1(store, instance);
    await store.batch(uuid, INSTALL);
    return uuid;
  } catch (error) {
    await updateUnready(instance, { status: "failed", lastError: errorText(error) });
    logFailure(`Database ${instance.databaseId} could not be provisioned`, "error")(error);
    throw notReady("The database is not ready yet. Try again");
  }
}

async function markReady(instance: InstanceRow, size: number | null): Promise<void> {
  const readyAt = new Date();
  const measured = size === null ? {} : { sizeBytes: size, sizeMeasuredAt: readyAt };
  await updateUnready(instance, { status: "ready", lastError: "", readyAt, ...measured });
}

/**
 * Makes sure the D1 database exists and has its schema, then marks it ready. Safe to repeat and to run twice at once:
 * every attempt uses the stored name (D1 answers with the database an earlier attempt made) and the schema statements
 * are all `IF NOT EXISTS`. A database is ready only after both steps.
 */
export async function provision(instance: InstanceRow): Promise<InstanceRow> {
  if (!isCustomerInstance(instance)) throw notReady("The database mapping is invalid");
  if (instance.status === "ready" && instance.d1Uuid) return instance;
  const store = configuredStore();
  await updateUnready(instance, { attempts: sql`${databaseInstances.attempts} + 1` });
  const uuid = await install(store, instance);
  // A failure leaves it to the next usage request.
  const size = await store.size(uuid).catch(logFailure("A database could not be measured"));
  await markReady(instance, size);
  const [fresh] = await db
    .select()
    .from(databaseInstances)
    .where(eq(databaseInstances.id, instance.id))
    .limit(1);
  if (fresh) return fresh;
  throw notReady("The database is not ready yet. Try again");
}
