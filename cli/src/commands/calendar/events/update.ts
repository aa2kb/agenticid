import { request } from "../../../api/request";
import { EVENT_ARGUMENT } from "../../../calendar/event-arguments";
import { EVENT_FLAGS } from "../../../calendar/event-flags";
import { readEvent } from "../../../calendar/read-event";
import { hasValues } from "../../../flags/has-values";
import { isOn } from "../../../flags/is-on";
import { readArgument } from "../../../flags/read-argument";
import { usageError } from "../../../flags/usage-error";
import { showAnswer } from "../../../output/show-answer";
import { AGENT } from "../../../planning/agent-flag";
import { readOwner } from "../../../planning/read-owner";
import type { Command } from "../../../types";

/** `agenticid calendar events update`. */
export const calendarEventsUpdate: Command = {
  path: ["calendar", "events", "update"],
  summary: "Change an event (organizer only); moving it asks every guest to answer again",
  example: "agenticid calendar events update ce_abc123 --start 2026-12-15T10:00:00+04:00",
  positionals: [EVENT_ARGUMENT],
  flags: [
    AGENT,
    ...EVENT_FLAGS,
    { name: "clear-guests", type: "boolean", description: "Remove every guest" },
  ],
  auth: true,
  run: async (context) => {
    const noGuests = isOn(context, "clear-guests") ? { guests: [] } : {};
    const body = { ...readEvent(context), ...noGuests };
    if (!hasValues(body)) {
      throw usageError("Give at least one thing to change, such as --title or --start");
    }
    const answer = await request(context, "PATCH /v1/calendar/events/{id}", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
      body,
    });
    showAnswer(context, answer, () => `Updated ${answer.event.title} (${answer.event.id})\n`);
  },
};
