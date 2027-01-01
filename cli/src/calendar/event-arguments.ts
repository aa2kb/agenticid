import type { Positional } from "../types";

/** The event a command works on. */
export const EVENT_ARGUMENT: Positional = {
  name: "event",
  description: "Event id (ce_…)",
  required: true,
};

/** The private link a guest answers with. */
export const GUEST_LINK: Positional = {
  name: "link",
  description:
    "The answer link from the invitation email (https://app.agenticid.cloud/rsvp/<token>), or just its token",
  required: true,
};
