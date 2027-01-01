import type { DatabaseUsage } from "@/lib/api/operations";

import { writeDate } from "../output/write-date";
import { writeSize } from "../output/write-size";

const GIB = 1_073_741_824;

function writeStorage(bytes: number | null): string {
  if (bytes === null) return "unknown";
  return bytes < GIB ? writeSize(bytes) : `${(bytes / GIB).toFixed(2)} GiB`;
}

/** Says how much of its storage a database uses, and when that was measured. */
export function describeUsage(usage: DatabaseUsage): string {
  const { usedBytes, limitBytes, state, measuredAt } = usage;
  const measured = measuredAt === null ? "" : `, measured ${writeDate(measuredAt)}`;
  return `${writeStorage(usedBytes)} of ${writeStorage(limitBytes)} (${state}${measured})`;
}
