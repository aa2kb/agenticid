import type { Priority } from "./rules";

/** How urgent a priority is; higher comes first. */
export const PRIORITY_RANK = {
  urgent: 3,
  high: 2,
  normal: 1,
  low: 0,
} as const satisfies Record<Priority, number>;
