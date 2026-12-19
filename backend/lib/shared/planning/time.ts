/**
 * Time on the calendar and on tasks. Everything is shown in one time zone, Asia/Dubai (UTC+4, no daylight saving), so
 * an event sits on the same day for everyone. Instants cross the API as ISO 8601 with an offset; all-day events and task
 * due dates are plain days (YYYY-MM-DD).
 */
export const TIME_ZONE = "Asia/Dubai";
export const OFFSET_LABEL = "UTC+4";
const OFFSET_MS = 4 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const LOCAL = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i;

/** True for a real calendar day written YYYY-MM-DD. */
export function isDay(value: string): boolean {
  const m = DAY.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === mo - 1 &&
    date.getUTCDate() === d
  );
}

/** The instant a day starts (00:00 in the calendar's zone). */
export function dayStart(day: string): Date {
  const m = DAY.exec(day)!;
  return new Date(
    Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - OFFSET_MS,
  );
}

/** The calendar day an instant falls on. */
export function dayOf(instant: Date): string {
  return new Date(instant.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

export const addDays = (day: string, days: number): string =>
  dayOf(new Date(dayStart(day).getTime() + days * DAY_MS));

/** An instant as ISO 8601 in the calendar's zone, such as 2026-12-14T10:00:00+04:00. */
export function isoLocal(instant: Date): string {
  return `${new Date(instant.getTime() + OFFSET_MS).toISOString().slice(0, 19)}+04:00`;
}

/** An instant from ISO 8601 with an offset or Z; without one the time is read in the calendar's zone. Null when it is not one. */
export function parseInstant(value: string): Date | null {
  const text = value.trim();
  let candidate: string | null = null;
  const local = LOCAL.exec(text);
  if (local)
    candidate = `${local[1]}T${local[2]}:${local[3]}:${local[4] ?? "00"}+04:00`;
  else if (WITH_OFFSET.test(text)) candidate = text;
  if (!candidate) return null;
  const ms = Date.parse(candidate);
  if (Number.isNaN(ms)) return null;
  // Date.parse accepts 2026-02-31 and rolls it over; reject it.
  if (!isDay(candidate.slice(0, 10))) return null;
  return new Date(ms);
}

/** The start of a range given as a day or an instant. */
export function parseRangeEdge(value: string): Date | null {
  return isDay(value) ? dayStart(value) : parseInstant(value);
}
