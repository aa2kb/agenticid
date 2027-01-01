import { request } from "../../../api/request";
import { EVENT_FLAGS } from "../../../calendar/event-flags";
import { readEvent } from "../../../calendar/read-event";
import { requireText } from "../../../flags/require-text";
import { showAnswer } from "../../../output/show-answer";
import { AGENT } from "../../../planning/agent-flag";
import { readOwner } from "../../../planning/read-owner";
import type { Command } from "../../../types";

/** `agenticid calendar events create`. */
export const calendarEventsCreate: Command = {
  path: ["calendar", "events", "create"],
  summary: "Create an event; you become the organizer",
  example:
    'agenticid calendar events create --title "Standup" --start 2026-12-14T09:00:00+04:00 --end 2026-12-14T09:30:00+04:00 --repeat weekly --guest ada@your-workspace.agenticid.cloud',
  positionals: [],
  flags: [AGENT, ...EVENT_FLAGS],
  auth: true,
  run: async (context) => {
    const needed = { title: requireText(context, "title"), start: requireText(context, "start") };
    const answer = await request(context, "POST /v1/calendar/events", {
      query: readOwner(context),
      body: { ...readEvent(context), ...needed },
    });
    showAnswer(context, answer, () => `Created ${answer.event.title} (${answer.event.id})\n`);
  },
};
