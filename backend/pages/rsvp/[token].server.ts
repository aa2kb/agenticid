import { defineHandler } from "void";
import type { InferProps } from "void";

import { ApiProblemError } from "@/server/api/problem";
import { rsvpView } from "@/server/planning/rsvp/rsvp-view";

export type Props = InferProps<typeof loader>;

/** The guest's invitation page: the event behind the link in the email, or nothing when the link is unknown or the event is gone. */
export const loader = defineHandler(async (c) => {
  c.header("cache-control", "no-store");
  c.header("x-robots-tag", "noindex");
  c.header("referrer-policy", "no-referrer");
  const token = c.req.param("token") ?? "";
  try {
    return { token, event: await rsvpView(token) };
  } catch (error) {
    if (error instanceof ApiProblemError) return { token, event: null };
    throw error;
  }
});
