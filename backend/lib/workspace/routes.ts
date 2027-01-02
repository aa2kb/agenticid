import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { addressRoutes } from "./api/address-routes";
import { brandingRoutes } from "./api/branding-routes";
import { logoRoute } from "./logo-route";

/**
 * The workspace's own settings, written once and mounted twice: /v1 for agent keys and /api for the console. Published
 * logos have one public address, which comes with /v1.
 */
export function workspaceRoutes(
  prefix: Mount["prefix"],
  identify: Mount["identify"],
): OpenAPIHono<ApiEnv> {
  const mount = { prefix, identify };
  const routes = new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest });
  for (const areaRoutes of [addressRoutes, brandingRoutes]) routes.route("/", areaRoutes(mount));
  if (prefix === "/v1") routes.route("/", logoRoute);
  return routes;
}
