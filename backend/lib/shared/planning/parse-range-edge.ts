import { dayStart } from "./day-start";
import { isDay } from "./is-day";
import { parseInstant } from "./parse-instant";

/** The start of a range given as a day or an instant. */
export const parseRangeEdge = (value: string): Date | null =>
  isDay(value) ? dayStart(value) : parseInstant(value);
