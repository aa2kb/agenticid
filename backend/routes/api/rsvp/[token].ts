import { defineHandler } from "void";

import { ApiProblemError } from "@/server/api/problem";
import { apiError } from "@/server/errors";
import { requireSameOriginJson } from "@/server/guards";
import { jsonBody } from "@/server/json-body";
import { rsvpAnswer } from "@/server/planning/rsvp/rsvp-answer";
import { rsvpView } from "@/server/planning/rsvp/rsvp-view";

const NO_STORE = {
  "cache-control": "no-store",
  "x-robots-tag": "noindex",
  "referrer-policy": "no-referrer",
};

const failed = (
  c: { json: (body: unknown, status: number, headers: Record<string, string>) => Response },
  error: unknown,
): Response => {
  if (error instanceof ApiProblemError) {
    return c.json(apiError(error.code, error.message), error.status, NO_STORE);
  }
  throw error;
};

const sentResponse = (body: unknown): unknown =>
  typeof body === "object" && body !== null && "response" in body ? body.response : undefined;

/** A guest outside the workspace reads their invitation: GET /api/rsvp/<token>. No sign-in; the token is the key . */
export const GET = defineHandler(async (c) => {
  try {
    return c.json(await rsvpView(c.req.param("token") ?? ""), 200, NO_STORE);
  } catch (error) {
    return failed(c, error);
  }
});

/** ... and answers it: POST /api/rsvp/<token> { response: "accepted" | "tentative" | "declined" }. */
export const POST = defineHandler(requireSameOriginJson, async (c) => {
  try {
    const sent = sentResponse(await jsonBody(c.req));
    return c.json(await rsvpAnswer(c.req.param("token") ?? "", sent), 200, NO_STORE);
  } catch (error) {
    return failed(c, error);
  }
});
