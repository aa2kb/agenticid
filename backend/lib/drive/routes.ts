import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { driveItemRoutes } from "./drive-item-routes";
import { grantRoutes } from "./grant-routes";
import { nodeRoutes } from "./node-routes";

/**
 * The Drive API, written once and mounted twice: /v1/drives… for agent keys (scope drive:self) and /api/drives… for
 * the console (Clerk session plus the agent the person is acting as). Both call the same services, so both enforce
 * the same permissions. `identify` sets the calling agent as `actor`.
 */
export function driveRoutes(
  prefix: Mount["prefix"],
  identify: Mount["identify"],
): OpenAPIHono<ApiEnv> {
  const mount = { prefix, identify };
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .route("/", driveItemRoutes(mount))
    .route("/", nodeRoutes(mount))
    .route("/", grantRoutes(mount));
}
