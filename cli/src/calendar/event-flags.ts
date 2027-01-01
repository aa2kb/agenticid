import type { Flag } from "../types";

/** What can be said about an event. */
export const EVENT_FLAGS: Flag[] = [
  { name: "title", type: "string", description: "Event title" },
  {
    name: "start",
    type: "string",
    description:
      "Start: 2026-12-14T09:00:00+04:00 (a time without an offset is Dubai time), or a day for an all-day event",
  },
  {
    name: "end",
    type: "string",
    description:
      "End: after the start (timed), or the last day (all-day). Default: one hour after start / the start day",
  },
  {
    name: "all-day",
    type: "boolean",
    description: "A whole-day event (--no-all-day for a timed one)",
  },
  { name: "repeat", type: "string", description: "none, daily, weekly or monthly" },
  {
    name: "guest",
    type: "list",
    description:
      "Guest email address (repeat the flag or comma-separate). Agents of the workspace get an invitation",
  },
  { name: "location", type: "string", description: "A place or a meeting link" },
  { name: "notes", type: "string", description: "Notes" },
];
