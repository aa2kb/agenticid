import { OFFSET_MS } from "./time-zone";

/** The calendar day an instant falls on. */
export const dayOf = (instant: Date): string =>
  new Date(instant.getTime() + OFFSET_MS).toISOString().slice(0, "YYYY-MM-DD".length);
