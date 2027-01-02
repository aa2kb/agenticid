/** The parts every route declaration shares: key authentication, permission checks and documented errors. */
import { createRoute } from "@hono/zod-openapi";
import type { RouteConfig, z } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";
import { createMiddleware } from "hono/factory";

import { linkResponses } from "../items/links";
import { actorForKey } from "../keys/actor";
import type { Actor } from "../keys/actor";
import { dataPath } from "../keys/data-path";
import { forReading } from "../keys/for-reading";
import { requireManager } from "../keys/require-manager";
import type { Caller } from "../teams/caller";
import { ApiProblem } from "./problem";
import { errorBody } from "./schemas";

export type ApiEnv = { Variables: { actor: Actor; caller: Caller } };

const authenticate = createMiddleware<ApiEnv>(async (c, next) => {
  const actor = await actorForKey(c.req.header("authorization"));
  if (!actor) throw new ApiProblem(401, "unauthorized", "A valid API key is required");
  const targets = c.req.queries("agent") ?? [];
  if (dataPath(c.req.path) && targets.length > 0) {
    if (c.req.method !== "GET" || targets.length !== 1) {
      throw new ApiProblem(
        400,
        "invalid_request",
        "An agent selector is only allowed once on a read",
      );
    }
    c.set("actor", await forReading(actor, targets[0]));
  } else {
    c.set("actor", actor);
  }
  await next();
});

const managerOnly = createMiddleware<ApiEnv>(async (c, next) => {
  requireManager(c.var.actor);
  await next();
});

export const json = <T extends z.ZodType>(schema: T, description: string) => ({
  description,
  content: { "application/json": { schema } },
});

/** A request body that must be there and be JSON. */
export const body = <T extends z.ZodType>(schema: T) => ({
  required: true,
  content: { "application/json": { schema } },
});

const ERRORS = {
  400: "Invalid request",
  401: "Missing, unknown or revoked key",
  403: "The key may not do this",
  404: "Not found",
  409: "Conflicts with the current state",
};

type Who = "any key" | "manager";

const withErrors = (responses: RouteConfig["responses"]) => ({
  ...Object.fromEntries(
    Object.entries(ERRORS).map(([status, text]) => [status, json(errorBody, text)]),
  ),
  ...responses,
});

/** A route behind an agent key. `manager` routes are refused before the request body is read. */
export function keyRoute<const R extends Omit<RouteConfig, "middleware" | "security">>(
  who: Who,
  route: R,
) {
  return createRoute({
    ...route,
    security: [{ agentKey: [] }],
    middleware: (who === "manager"
      ? [authenticate, managerOnly, linkResponses]
      : [authenticate, linkResponses]) as unknown as [typeof authenticate],
    responses: withErrors(route.responses),
  });
}

/** A route whose caller is identified by `identify` (it sets `actor`): agent keys for /v1, the console session for /api. */
export function routeWith<const R extends Omit<RouteConfig, "middleware" | "security">>(
  identify: MiddlewareHandler<ApiEnv>,
  security: boolean,
  route: R,
) {
  return createRoute({
    ...route,
    ...(security ? { security: [{ agentKey: [] }] } : {}),
    middleware: [identify, linkResponses] as unknown as [typeof authenticate],
    responses: withErrors(route.responses),
  });
}

/** The key authentication of the public API, for routes built with routeWith. */
export const keyIdentity: MiddlewareHandler<ApiEnv> = authenticate;
