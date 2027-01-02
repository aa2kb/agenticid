import type { RouteConfig } from "@hono/zod-openapi";

import { json } from "./json";
import { errorBody } from "./schemas";

const ERRORS = {
  400: "Invalid request",
  401: "Missing, unknown or revoked key",
  403: "The key may not do this",
  404: "Not found",
  409: "Conflicts with the current state",
};

/** The documented answers of a route: its own, and the refusals every route shares. */
export const withErrors = (responses: RouteConfig["responses"]): RouteConfig["responses"] => ({
  ...Object.fromEntries(
    Object.entries(ERRORS).map(([status, text]) => [status, json(errorBody, text)]),
  ),
  ...responses,
});
