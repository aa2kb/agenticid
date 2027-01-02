import type { RouteConfig } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { routeWith } from "./route";
import type { ApiEnv } from "./route";

/** What a route declares; the mount adds the prefix, the caller and the errors every route shares. */
export type Operation = Omit<RouteConfig, "middleware" | "security">;
export type Mount = {
  /** `/v1` is the public API, which documents its key; `/api` is the console's way into the same routes. */
  prefix: "/v1" | "/api";
  identify: MiddlewareHandler<ApiEnv>;
};

/** An operation as a route of one mount. */
export function mountedRoute<const Declared extends Operation>(
  { prefix, identify }: Mount,
  operation: Declared,
): ReturnType<typeof routeWith<Declared & { path: string }>> {
  const path = `${prefix}${operation.path}`;
  const by = prefix === "/v1" ? "agent key" : "session";
  return routeWith({ identify, by }, { ...operation, path });
}
