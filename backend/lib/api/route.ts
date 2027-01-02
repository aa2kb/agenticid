/** The parts every route declaration shares: who is calling, links in the answer and documented errors. */
import { createRoute } from "@hono/zod-openapi";
import type { RouteConfig } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { linkResponses } from "../items/links";
import type { Actor } from "../keys/actor";
import type { Caller } from "../teams/caller";
import { withErrors } from "./with-errors";

export type ApiEnv = { Variables: { actor: Actor; caller: Caller } };

/** What a route declares itself; the caller, the links and the shared errors are added to it. */
export type DeclaredRoute = Omit<RouteConfig, "middleware" | "security">;
type SharedParts = {
  middleware: [MiddlewareHandler<ApiEnv>, MiddlewareHandler<ApiEnv>];
  responses: RouteConfig["responses"];
};
export type ApiRoute<R extends DeclaredRoute> = ReturnType<
  typeof createRoute<R["path"], R & SharedParts>
>;

/** Who may call a route: `identify` sets `actor`, from an agent key (which the API reference then names) or the console session. */
export type Access = { identify: MiddlewareHandler<ApiEnv>; by: "agent key" | "session" };

/** A route with its caller, the links in its answer and the errors every route shares. */
export function routeWith<const R extends DeclaredRoute>(
  { identify, by }: Access,
  route: R,
): ApiRoute<R> {
  return createRoute<R["path"], R & SharedParts>({
    ...route,
    ...(by === "agent key" ? { security: [{ agentKey: [] }] } : {}),
    middleware: [identify, linkResponses],
    responses: withErrors(route.responses),
  });
}
