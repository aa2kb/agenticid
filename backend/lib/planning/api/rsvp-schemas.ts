import { z } from "@hono/zod-openapi";

import { displaySchema } from "../../workspace/api/branding-schemas";
import { REPEATS, RESPONSES } from "../calendar/rules";

/** The guest's private answer link (a guest outside the workspace): the one-event view the link opens. */
export const rsvpParam = z.object({
  token: z.string().openapi({
    param: { name: "token", in: "path" },
    description:
      "The guest's private token: the last part of the answer link in the invitation email (https://app.agenticid.cloud/rsvp/<token>)",
  }),
});
export const rsvpSchema = z
  .object({
    title: z.string(),
    branding: displaySchema,
    organizer: z.string().openapi({ description: "The organizer's name" }),
    when: z.string().openapi({ description: "The time in words, in Dubai time" }),
    allDay: z.boolean(),
    start: z.string(),
    end: z.string(),
    repeat: z.enum(REPEATS),
    location: z.string(),
    notes: z.string(),
    guest: z.string().openapi({ description: "The address the invitation was sent to" }),
    response: z.enum(["needs_response", ...RESPONSES]),
  })
  .openapi("GuestInvitation");
export const rsvpInput = z.object({ response: z.enum(RESPONSES) }).openapi("GuestAnswer");
