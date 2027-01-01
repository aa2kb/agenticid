import { request } from "../../../api/request";
import { GUEST_LINK } from "../../../calendar/event-arguments";
import { readGuestToken } from "../../../calendar/read-guest-token";
import { requireText } from "../../../flags/require-text";
import { showAnswer } from "../../../output/show-answer";
import type { Command } from "../../../types";

/** `agenticid calendar rsvp answer`. */
export const calendarRsvpAnswer: Command = {
  path: ["calendar", "rsvp", "answer"],
  summary:
    "Guest outside the workspace: answer accepted, tentative or declined on your private link (no sign-in, no key)",
  example:
    "agenticid calendar rsvp answer https://app.agenticid.cloud/rsvp/<token> --response accepted",
  positionals: [GUEST_LINK],
  flags: [{ name: "response", type: "string", description: "accepted, tentative or declined" }],
  run: async (context) => {
    const path = { token: readGuestToken(context) };
    const body = { response: requireText(context, "response") };
    const answer = await request(context, "POST /v1/calendar/rsvp/{token}", {
      path,
      body,
      key: null,
    });
    showAnswer(context, answer, () => `You answered ${answer.response} to ${answer.title}\n`);
  },
};
