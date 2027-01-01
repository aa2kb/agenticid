/**
 * The guest's own link as a public API: GET/POST /v1/calendar/rsvp/{token}. There is no agent key and no workspace membership:
 * the private token in the path is the only authorization, and it opens one event for one guest (backend/lib/planning/rsvp.ts).
 * The console page /rsvp/<token> uses the same service, so the page, this API and the CLI give the same outcomes.
 */
import { createRoute, OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import { body, json } from "../api/route";
import { errorBody } from "../api/schemas";
import { rsvpAnswer, rsvpView } from "./rsvp";
import { rsvpInput, rsvpParam, rsvpSchema } from "./schemas";

const ERRORS = {
  400: json(errorBody, "Invalid request: the answer must be accepted, tentative or declined"),
  404: json(errorBody, "The link is invalid, or the guest was removed, or the event was deleted"),
};
const NO_INDEX = { "x-robots-tag": "noindex", "referrer-policy": "no-referrer" };
const description =
  "Authorized only by the guest's private token (no API key, no workspace membership). The token opens this one event for this one guest and nothing else; it stops working when the guest is removed or the event is deleted.";

export function rsvpRoutes() {
  return new OpenAPIHono({ defaultHook: invalidRequest })
    .openapi(
      createRoute({
        method: "get",
        path: "/v1/calendar/rsvp/{token}",
        tags: ["Calendar"],
        summary: "Guest: read the invitation behind your private link",
        description,
        security: [],
        request: { params: rsvpParam },
        responses: { 200: json(rsvpSchema, "The event and your answer so far"), ...ERRORS },
      }),
      async (c) => c.json(await rsvpView(c.req.valid("param").token), 200, NO_INDEX),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/v1/calendar/rsvp/{token}",
        tags: ["Calendar"],
        summary:
          "Guest: answer the invitation (accept, tentative, decline); you may change your answer",
        description,
        security: [],
        request: { params: rsvpParam, body: body(rsvpInput) },
        responses: { 200: json(rsvpSchema, "The event with your new answer"), ...ERRORS },
      }),
      async (c) =>
        c.json(
          await rsvpAnswer(c.req.valid("param").token, c.req.valid("json").response),
          200,
          NO_INDEX,
        ),
    );
}
