import type { CalendarEvent } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { EVENT_ARGUMENT } from "../../../calendar/event-arguments";
import { readArgument } from "../../../flags/read-argument";
import { drawCard } from "../../../output/draw-card";
import { showAnswer } from "../../../output/show-answer";
import { skipEmpty } from "../../../output/skip-empty";
import { writeAgent } from "../../../output/write-agent";
import { AGENT } from "../../../planning/agent-flag";
import { readOwner } from "../../../planning/read-owner";
import type { Command } from "../../../types";

const WIDTH = 9;

function describeGuests({ guests }: CalendarEvent): string {
  return guests.map(({ email, response }) => `${email} [${response}]`).join(", ");
}

function describeEvent(event: CalendarEvent): string {
  const answered = event.response === null ? "" : ` (${event.response})`;
  return drawCard({
    heading: event.title,
    width: WIDTH,
    fields: [
      ["Id", event.id],
      ["Start", event.start],
      ["End", `${event.end}${event.allDay ? " (all day, last day)" : ""}`],
      ["Repeat", event.repeat],
      ["Organizer", writeAgent(event.organizer, "?")],
      ["You are", `${event.role}${answered}`],
      ["Where", skipEmpty(event.location)],
      ["Guests", skipEmpty(describeGuests(event))],
    ],
    text: event.notes,
  });
}

/** `agenticid calendar events get`. */
export const calendarEventsGet: Command = {
  path: ["calendar", "events", "get"],
  summary: "Show one event you organize or were invited to",
  example: "agenticid calendar events get ce_abc123",
  positionals: [EVENT_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/calendar/events/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
    });
    showAnswer(context, answer, () => describeEvent(answer.event));
  },
};
