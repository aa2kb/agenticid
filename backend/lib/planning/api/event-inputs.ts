import { z } from "@hono/zod-openapi";

import {
  EMAIL_MAX,
  GUESTS_MAX,
  LOCATION_MAX,
  NOTES_MAX,
  REPEATS,
  RESPONSES,
  TITLE_MAX,
} from "../calendar/rules";
import { when } from "./time-schemas";

const eventFields = {
  title: z.string().max(TITLE_MAX + 100),
  notes: z
    .string()
    .max(NOTES_MAX + 100)
    .optional(),
  location: z
    .string()
    .max(LOCATION_MAX + 100)
    .optional(),
  allDay: z
    .boolean()
    .optional()
    .openapi({ description: "An all-day event covers whole days; send start and end as days" }),
  start: when,
  end: when.optional().openapi({
    description:
      "Default: one hour after start (timed) or the start day (all-day). Timed: must be after start. All-day: the last day, on or after start",
  }),
  repeat: z.enum(REPEATS).optional().openapi({
    description: "Default none. A repeating event is one record that repeats from its start",
  }),
  guests: z
    .array(z.string().max(EMAIL_MAX))
    .max(GUESTS_MAX)
    .optional()
    .openapi({
      description: `Up to ${GUESTS_MAX} email addresses. A guest that is an agent of the workspace receives the invitation in its calendar; other addresses are recorded and not emailed`,
    }),
};

export const eventInput = z.strictObject(eventFields).openapi("CalendarEventInput");
export const eventPatch = z
  .strictObject({ ...eventFields, title: eventFields.title.optional(), start: when.optional() })
  .refine((change) => Object.keys(change).length > 0, {
    error: "Send at least one field to change",
  })
  .openapi("CalendarEventChange", {
    description:
      "Only the organizer changes an event. Leave out what stays. Changing the start, end, all-day or repeat asks every guest to answer again. Changing only start keeps the duration; switching all-day needs start and end",
  });

export const respondInput = z
  .strictObject({ response: z.enum(RESPONSES) })
  .openapi("CalendarResponse");
