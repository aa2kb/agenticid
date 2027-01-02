import { LIMITS } from "@/lib/databases/fields";

import { ApiProblemError } from "../api/problem";
import type { InstanceRow } from "./access";
import { refreshUsage } from "./refresh-usage";

/** From this share of the limit on, every write measures the database first. */
const NEARLY_FULL = 0.95;

/** Refuses a write when the database has reached its capacity (the platform limit of one D1 database). */
export async function checkCapacity(instance: InstanceRow): Promise<void> {
  const known = instance.sizeBytes ?? 0;
  if (known < LIMITS.capacityBytes * NEARLY_FULL) return;
  const { usedBytes } = await refreshUsage(instance, { force: true });
  if (usedBytes === null || usedBytes < LIMITS.capacityBytes) return;
  throw new ApiProblemError(
    413,
    "database_full",
    "This database reached its storage limit of 10 GB. Archive rows you do not need or move them to another database",
  );
}
