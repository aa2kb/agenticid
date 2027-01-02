import { dayOf } from "./day-of";
import { dayStart } from "./day-start";
import { DAY_MS } from "./time-zone";

/** The day this many days later, or earlier for a negative number. */
export const addDays = (day: string, days: number): string =>
  dayOf(new Date(dayStart(day).getTime() + days * DAY_MS));
