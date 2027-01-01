import { request } from "../../api/request";
import { drawEventPage } from "../../calendar/draw-event-page";
import { readPage } from "../../flags/read-page";
import { readText } from "../../flags/read-text";
import { showAnswer } from "../../output/show-answer";
import { AGENT } from "../../planning/agent-flag";
import { LONG_PAGE_FLAGS } from "../../planning/long-page-flags";
import { readOwner } from "../../planning/read-owner";
import type { Command } from "../../types";

/** `agenticid calendar invitations`. */
export const calendarInvitations: Command = {
  path: ["calendar", "invitations"],
  summary: "List the events you were invited to (not the ones you organize)",
  example: "agenticid calendar invitations --response needs_response",
  positionals: [],
  flags: [
    AGENT,
    {
      name: "response",
      type: "string",
      description: "needs_response, accepted, tentative or declined",
    },
    { name: "from", type: "string", description: "Start of the range (default: today)" },
    { name: "to", type: "string", description: "End of the range, exclusive" },
    ...LONG_PAGE_FLAGS,
  ],
  auth: true,
  run: async (context) => {
    const answer = await request(context, "GET /v1/calendar/invitations", {
      query: {
        ...readOwner(context),
        response: readText(context, "response"),
        from: readText(context, "from"),
        to: readText(context, "to"),
        ...readPage(context),
      },
    });
    showAnswer(context, answer, () => drawEventPage(answer));
  },
};
