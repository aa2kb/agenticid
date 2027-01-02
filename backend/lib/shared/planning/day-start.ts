import { OFFSET_MS } from "./time-zone";
import { utcMidnight } from "./utc-midnight";

/** The instant a day starts (00:00 in the calendar's zone). */
export function dayStart(day: string): Date {
  const midnight = utcMidnight(day);
  if (!midnight) throw new TypeError("A day needs the form YYYY-MM-DD");
  return new Date(midnight.getTime() - OFFSET_MS);
}
