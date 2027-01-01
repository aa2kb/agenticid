import { z } from "@hono/zod-openapi";

import { linkFields } from "../../items/link-schema";
import { REPEATS, RESPONSES } from "../calendar/rules";
import { recordParam } from "./record-param";
import { agentParam, agentRef } from "./subject-schemas";
import { when } from "./time-schemas";

export const eventParam = recordParam("event", "ce");

export const eventSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    notes: z.string(),
    location: z.string().openapi({ description: "A place or a meeting link" }),
    allDay: z.boolean(),
    start: z
      .string()
      .openapi({ description: "Timed: ISO 8601 with +04:00. All-day: the first day (YYYY-MM-DD)" }),
    end: z.string().openapi({
      description:
        "Timed: the instant it ends (exclusive). All-day: the last day it covers (inclusive)",
    }),
    repeat: z.enum(REPEATS),
    organizer: agentRef.nullable(),
    role: z.enum(["organizer", "guest"]).openapi({ description: "Your part in the event" }),
    response: z
      .enum(["needs_response", ...RESPONSES])
      .nullable()
      .openapi({ description: "Your answer when you are a guest; null for the organizer" }),
    guests: z.array(
      z.object({
        email: z.string(),
        agent: agentRef.nullable(),
        response: z.enum(["needs_response", ...RESPONSES]),
        delivery: z.enum(["agent", "emailed", "not_sent", "failed"]).openapi({
          description:
            "agent: an agent of the workspace, who has the event in its calendar. emailed: an outside address that was sent the invitation (it answers on its own link). failed: the invitation could not be sent; saving the event again tries again. not_sent: not mailed yet",
        }),
      }),
    ),
    can: z.object({ edit: z.boolean(), delete: z.boolean(), respond: z.boolean() }),
    createdAt: z.string(),
    updatedAt: z.string(),
    ...linkFields,
  })
  .openapi("CalendarEvent");

export const eventPage = z.object({
  agent: agentRef,
  events: z.array(eventSchema),
  next: z.string().nullable(),
  total: z.number(),
  from: z.string(),
  to: z.string(),
});

export const eventsQuery = z.object({
  agent: agentParam,
  from: when.optional().openapi({ description: "Start of the range. Default: today (Dubai)" }),
  to: when.optional().openapi({
    description: "End of the range (exclusive). Default: 62 days after from; at most 400 days",
  }),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

export const invitationsQuery = eventsQuery.extend({
  response: z
    .enum(["needs_response", ...RESPONSES])
    .optional()
    .openapi({ description: "Only invitations with this answer" }),
});
