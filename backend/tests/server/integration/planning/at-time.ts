/** Generate an instant in the test calendar's fixed Dubai time zone. */
export const at = (day: number, hour: number, minute = 0): string =>
  `2026-12-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00+04:00`;
