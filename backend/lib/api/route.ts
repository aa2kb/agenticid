/** The parts every route declaration shares: who is calling, links in the answer and documented errors. */
import { createRoute } from "@hono/zod-openapi";
import type { RouteConfig, z } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";
import { createMiddleware } from "hono/factory";

import { linkResponses } from "../items/links";
import { actorForKey } from "../keys/actor";
import type { Actor } from "../keys/actor";
import { dataPath } from "../keys/data-path";
import { forReading } from "../keys/for-reading";
import type { Caller } from "../teams/caller";
import { ApiProblem } from "./problem";
import { errorBody } from "./schemas";

export type ApiEnv = { Variables: { actor: Actor; caller: Caller } };

/** An answer whose body is JSON of this shape. */
export const json = <T extends z.ZodType>(
  schema: T,
  description: string,
): { description: string; content: { "application/json": { schema: T } } } => ({
  description,
  content: { "application/json": { schema } },
});

/** A request body that must be there and be JSON. */
export const body = <T extends z.ZodType>(
  schema: T,
): { required: boolean; content: { "application/json": { schema: T } } } => ({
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

/** The documented answers of a route: its own, and the refusals every route shares. */
const withErrors = (responses: RouteConfig["responses"]): RouteConfig["responses"] => ({
  ...Object.fromEntries(
    Object.entries(ERRORS).map(([status, text]) => [status, json(errorBody, text)]),
  ),
  ...responses,
});

/** What a route declares itself; the caller, the links and the shared errors are added to it. */
export type DeclaredRoute = Omit<RouteConfig, "middleware" | "security">;
type SharedParts = {
  middleware: [MiddlewareHandler<ApiEnv>, MiddlewareHandler<ApiEnv>];
  responses: RouteConfig["responses"];
};
export type ApiRoute<R extends DeclaredRoute> = ReturnType<
  typeof createRoute<R["path"], R & SharedParts>
>;

/** A route whose caller is identified by `identify` (it sets `actor`): agent keys for /v1, the console session for /api. */
export function routeWith<const R extends DeclaredRoute>(
  identify: MiddlewareHandler<ApiEnv>,
  security: boolean,
  route: R,
): ApiRoute<R> {
  return createRoute<R["path"], R & SharedParts>({
    ...route,
    ...(security ? { security: [{ agentKey: [] }] } : {}),
    middleware: [identify, linkResponses],
    responses: withErrors(route.responses),
  });
}

/** Who a request acts as: the key's agent, or on a read of its data the agent an Admin selected with `?agent=`. */
async function actorFor(key: Actor, method: string, selected: string[]): Promise<Actor> {
  if (selected.length === 0) return key;
  if (method !== "GET" || selected.length !== 1) {
    throw new ApiProblem(
      400,
      "invalid_request",
      "An agent selector is only allowed once on a read",
    );
  }
  return forReading(key, selected[0]);
}

/** The key authentication of the public API: sets `actor`, or refuses the request with 401. */
export const keyIdentity = createMiddleware<ApiEnv>(async (c, next) => {
  const key = await actorForKey(c.req.header("authorization"));
  if (!key) throw new ApiProblem(401, "unauthorized", "A valid API key is required");
  const selected = dataPath(c.req.path) ? c.req.queries("agent") : undefined;
  c.set("actor", await actorFor(key, c.req.method, selected ?? []));
  await next();
});
