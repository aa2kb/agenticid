import { isDay } from "./is-day";
import { ISO_OFFSET } from "./time-zone";

const LOCAL = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(:\d{2})?$/;
const WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i;

/** The same time with its offset: a time without one is in the calendar's zone. Null when it is not a time. */
function withOffset(text: string): string | null {
  const [, minutes, seconds = ":00"] = LOCAL.exec(text) ?? [];
  if (minutes) return minutes + seconds + ISO_OFFSET;
  return WITH_OFFSET.test(text) ? text : null;
}

/** An instant from ISO 8601 with an offset or Z; without one the time is read in the calendar's zone. Null when it is not one. */
export function parseInstant(value: string): Date | null {
  const text = withOffset(value.trim());
  if (text === null) return null;
  const time = Date.parse(text);
  // Date.parse accepts 2026-02-31 and rolls it over; reject it.
  if (Number.isNaN(time) || !isDay(text.slice(0, "YYYY-MM-DD".length))) return null;
  return new Date(time);
}
