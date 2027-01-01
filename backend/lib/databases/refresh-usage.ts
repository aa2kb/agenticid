import { databaseInstances } from "@schema";
import { eq } from "void/db";

import { readOnly } from "@/server/cutover";
import { db } from "@/server/database";

import { logFailure } from "../log-failure";
import type { InstanceRow } from "./access";
import { databaseStore } from "./current-store";
import type { DatabaseStore } from "./store";
import { usageOf } from "./usage-of";
import type { Usage } from "./usage-of";

const FRESH_MS = 60_000;

const isFresh = ({ sizeMeasuredAt }: InstanceRow): boolean =>
  sizeMeasuredAt !== null && Date.now() - sizeMeasuredAt.getTime() < FRESH_MS;

async function measure(store: DatabaseStore, uuid: string, instanceId: string): Promise<Usage> {
  const sizeBytes = await store.size(uuid);
  const size = { sizeBytes, sizeMeasuredAt: new Date() };
  if (!readOnly()) {
    await db.update(databaseInstances).set(size).where(eq(databaseInstances.id, instanceId));
  }
  return usageOf(size);
}

/** Measures the database again when the last measurement is older than a minute, or always with `force`. */
export async function refreshUsage(
  instance: InstanceRow,
  { force = false }: { force?: boolean | undefined } = {},
): Promise<Usage> {
  if (!instance.d1Uuid || instance.status !== "ready") return usageOf(instance);
  if (!force && isFresh(instance)) return usageOf(instance);
  const store = databaseStore();
  if (!store) return usageOf(instance, { refreshFailed: true });
  try {
    return await measure(store, instance.d1Uuid, instance.id);
  } catch (error) {
    logFailure(`Could not measure database ${instance.databaseId}`, "error")(error);
    return usageOf(instance, { refreshFailed: true });
  }
}
