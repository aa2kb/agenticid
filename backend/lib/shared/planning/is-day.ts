import { utcMidnight } from "./utc-midnight";

/** True for a real calendar day written YYYY-MM-DD. */
export const isDay = (value: string): boolean =>
  utcMidnight(value)?.toISOString().startsWith(value) ?? false;
