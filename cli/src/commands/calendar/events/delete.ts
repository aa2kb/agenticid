import { request } from "../../../api/request";
import { EVENT_ARGUMENT } from "../../../calendar/event-arguments";
import { readArgument } from "../../../flags/read-argument";
import { showAnswer } from "../../../output/show-answer";
import { AGENT } from "../../../planning/agent-flag";
import { readOwner } from "../../../planning/read-owner";
import type { Command } from "../../../types";

/** `agenticid calendar events delete`. */
export const calendarEventsDelete: Command = {
  path: ["calendar", "events", "delete"],
  summary: "Delete an event (organizer only); a repeating event loses every occurrence",
  example: "agenticid calendar events delete ce_abc123",
  positionals: [EVENT_ARGUMENT],
  flags: [AGENT],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "DELETE /v1/calendar/events/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
    });
    showAnswer(context, answer, () =>
      answer.occurrencesRemoved ? "Deleted the event and all its occurrences\n" : "Deleted\n",
    );
  },
};
