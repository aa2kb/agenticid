/**
 * The guest's own link as a public API: GET/POST /v1/calendar/rsvp/{token}. There is no agent key and no workspace membership:
 * the private token in the path is the only authorization, and it opens one event for one guest (rsvp-view.ts, rsvp-answer.ts).
 * The console page /rsvp/<token> uses the same service, so the page, this API and the CLI give the same outcomes.
 */
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";

import { body } from "../../api/body";
import { invalidRequest } from "../../api/invalid";
import { json } from "../../api/json";
import type { ApiEnv } from "../../api/route";
import { errorBody } from "../../api/schemas";
import { rsvpInput, rsvpParam, rsvpSchema } from "../api/rsvp-schemas";
import { rsvpAnswer } from "./rsvp-answer";
import { rsvpView } from "./rsvp-view";

const ERRORS = {
  400: json(errorBody, "Invalid request: the answer must be accepted, tentative or declined"),
  404: json(errorBody, "The link is invalid, or the guest was removed, or the event was deleted"),
};
const NO_INDEX = { "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };
const GUEST_LINK = { path: "/v1/calendar/rsvp/{token}", tags: ["Calendar"] };
const GUEST_ACCESS = {
  description:
    "Authorized only by the guest's private token (no API key, no workspace membership). The token opens this one event for this one guest and nothing else; it stops working when the guest is removed or the event is deleted.",
  security: [],
};

const readInvitation = createRoute({
  ...GUEST_LINK,
  method: "get",
  summary: "Guest: read the invitation behind your private link",
  ...GUEST_ACCESS,
  request: { params: rsvpParam },
  responses: { 200: json(rsvpSchema, "The event and your answer so far"), ...ERRORS },
});

const answerInvitation = createRoute({
  ...GUEST_LINK,
  method: "post",
  summary: "Guest: answer the invitation (accept, tentative, decline); you may change your answer",
  ...GUEST_ACCESS,
  request: { params: rsvpParam, body: body(rsvpInput) },
  responses: { 200: json(rsvpSchema, "The event with your new answer"), ...ERRORS },
});

/** The routes behind a guest's private answer link. */
export function rsvpRoutes(): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(readInvitation, async (c) =>
      c.json(await rsvpView(c.req.valid("param").token), 200, NO_INDEX),
    )
    .openapi(answerInvitation, async (c) => {
      const { token } = c.req.valid("param");
      const { response } = c.req.valid("json");
      return c.json(await rsvpAnswer(token, response), 200, NO_INDEX);
    });
}
