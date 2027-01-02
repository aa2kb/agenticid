/**
 * Time on the calendar and on tasks. Everything is shown in one time zone, Asia/Dubai (UTC+4, no daylight saving), so
 * an event sits on the same day for everyone. Instants cross the API as ISO 8601 with an offset; all-day events and task
 * due dates are plain days (YYYY-MM-DD).
 */
export const TIME_ZONE = "Asia/Dubai";
export const OFFSET_LABEL = "UTC+4";
/** The offset as an ISO 8601 time ends with it. */
export const ISO_OFFSET = "+04:00";
export const OFFSET_MS = 4 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
