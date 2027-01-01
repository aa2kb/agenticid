import { request } from "../../../api/request";
import { EVENT_ARGUMENT } from "../../../calendar/event-arguments";
import { readArgument } from "../../../flags/read-argument";
import { requireText } from "../../../flags/require-text";
import { showAnswer } from "../../../output/show-answer";
import { AGENT } from "../../../planning/agent-flag";
import { readOwner } from "../../../planning/read-owner";
import type { Command } from "../../../types";

/** `agenticid calendar events respond`. */
export const calendarEventsRespond: Command = {
  path: ["calendar", "events", "respond"],
  summary: "Answer an invitation: accepted, tentative or declined",
  example: "agenticid calendar events respond ce_abc123 --response tentative",
  positionals: [EVENT_ARGUMENT],
  flags: [
    AGENT,
    { name: "response", type: "string", description: "accepted, tentative or declined" },
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "POST /v1/calendar/events/{id}/respond", {
      path: { id: readArgument(context, 0) },
      query: readOwner(context),
      body: { response: requireText(context, "response") },
    });
    const { title, response } = answer.event;
    showAnswer(context, answer, () => `You answered ${response ?? "nothing"} to ${title}\n`);
  },
};
