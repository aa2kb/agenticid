import { LIMITS } from "@/lib/databases/limits";

import type { InstanceRow } from "./access";

export type Usage = {
  /** Bytes the database file takes, as last measured; null when it has never been measured. */
  usedBytes: number | null;
  limitBytes: number;
  availableBytes: number | null;
  measuredAt: number | null;
  /** `measured`: fresh; `stale`: the last measurement is more than 10 minutes old or could not be renewed; `unavailable`: never measured. */
  state: "measured" | "stale" | "unavailable";
  /** Fraction of the limit used (0 to 1); null when unavailable. */
  ratio: number | null;
};

const STALE_MS = 600_000;

/** The storage a database used when it was last measured. */
export function usageOf(
  { sizeBytes, sizeMeasuredAt }: Pick<InstanceRow, "sizeBytes" | "sizeMeasuredAt">,
  { refreshFailed = false }: { refreshFailed?: boolean } = {},
): Usage {
  const limitBytes = LIMITS.capacityBytes;
  if (sizeBytes === null || sizeMeasuredAt === null) {
    return {
      usedBytes: null,
      limitBytes,
      availableBytes: null,
      measuredAt: null,
      state: "unavailable",
      ratio: null,
    };
  }
  const measuredAt = sizeMeasuredAt.getTime();
  const isStale = refreshFailed || Date.now() - measuredAt > STALE_MS;
  return {
    usedBytes: sizeBytes,
    limitBytes,
    availableBytes: Math.max(limitBytes - sizeBytes, 0),
    measuredAt,
    state: isStale ? "stale" : "measured",
    ratio: Math.min(sizeBytes / limitBytes, 1),
  };
}
