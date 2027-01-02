import { ISO_OFFSET, OFFSET_MS } from "./time-zone";

/** An instant as ISO 8601 in the calendar's zone, such as 2026-12-14T10:00:00+04:00. */
export function isoLocal(instant: Date): string {
  const shifted = new Date(instant.getTime() + OFFSET_MS).toISOString();
  return shifted.slice(0, "YYYY-MM-DDTHH:MM:SS".length) + ISO_OFFSET;
}
