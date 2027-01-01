import type { calendarEvents, calendarGuests } from "@schema";

export type EventRow = typeof calendarEvents.$inferSelect;
export type GuestRow = typeof calendarGuests.$inferSelect;
/** When an event happens, as it is stored: an all-day event ends when the day after its last one starts. */
export type EventTimes = Pick<EventRow, "allDay" | "startsAt" | "endsAt">;
