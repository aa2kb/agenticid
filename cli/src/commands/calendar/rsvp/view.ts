import type { GuestInvitation } from "@/lib/api/operations";

import { request } from "../../../api/request";
import { GUEST_LINK } from "../../../calendar/event-arguments";
import { readGuestToken } from "../../../calendar/read-guest-token";
import { drawCard } from "../../../output/draw-card";
import { showAnswer } from "../../../output/show-answer";
import { skipEmpty } from "../../../output/skip-empty";
import type { Command } from "../../../types";

const WIDTH = 9;

function describeInvitation(event: GuestInvitation): string {
  return drawCard({
    heading: event.title,
    width: WIDTH,
    fields: [
      ["Organizer", event.organizer],
      ["When", event.when],
      ["Where", skipEmpty(event.location)],
      ["You", `${event.guest} (${event.response})`],
    ],
    text: event.notes,
  });
}

/** `agenticid calendar rsvp view`. */
export const calendarRsvpView: Command = {
  path: ["calendar", "rsvp", "view"],
  summary:
    "Guest outside the workspace: read the invitation behind your private link (no sign-in, no key)",
  example: "agenticid calendar rsvp view https://app.agenticid.cloud/rsvp/<token>",
  positionals: [GUEST_LINK],
  flags: [],
  run: async (context) => {
    const path = { token: readGuestToken(context) };
    const answer = await request(context, "GET /v1/calendar/rsvp/{token}", { path, key: null });
    showAnswer(context, answer, () => describeInvitation(answer));
  },
};
