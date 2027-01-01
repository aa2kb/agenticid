const MINUTE_LENGTH = "2026-12-14T09:00".length;

/** A time as people read it in an item's details: `2026-12-14 09:00 UTC`. */
export const utcMinute = (time: number | Date | string): string =>
  `${new Date(time).toISOString().replace("T", " ").slice(0, MINUTE_LENGTH)} UTC`;
