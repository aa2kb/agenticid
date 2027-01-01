import { request } from "../../../api/request";
import { drawEventPage } from "../../../calendar/draw-event-page";
import { readPage } from "../../../flags/read-page";
import { readText } from "../../../flags/read-text";
import { showAnswer } from "../../../output/show-answer";
import { AGENT } from "../../../planning/agent-flag";
import { LONG_PAGE_FLAGS } from "../../../planning/long-page-flags";
import { readOwner } from "../../../planning/read-owner";
import type { Command } from "../../../types";

/** `agenticid calendar events list`. */
export const calendarEventsList: Command = {
  path: ["calendar", "events", "list"],
  summary: "List events on a calendar in a range (organized and invited to)",
  example: "agenticid calendar events list --from 2026-12-01 --to 2027-01-01",
  positionals: [],
  flags: [
    AGENT,
    {
      name: "from",
      type: "string",
      description: "Start of the range: a day or a time with an offset (default: today)",
    },
    {
      name: "to",
      type: "string",
      description: "End of the range, exclusive (default: 62 days after --from; at most 400 days)",
    },
    ...LONG_PAGE_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/calendar/events", {
      query: {
        ...readOwner(context),
        from: readText(context, "from"),
        to: readText(context, "to"),
        ...readPage(context),
      },
    });
    showAnswer(context, answer, () => drawEventPage(answer));
  },
};
