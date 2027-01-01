/**
 * The Calendar and Tasks API, written once and mounted twice: /v1 for agent keys and /api for the console's signed-in
 * person. Both call the same services, so both enforce the same permissions.
 */
import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { eventRoutes } from "./api/event-routes";
import { invitationRoutes } from "./api/invitation-routes";
import { listRoutes } from "./api/list-routes";
import { taskRoutes } from "./api/task-routes";

/** The Calendar and Tasks routes of one mount. The list routes come first: `/tasks/{id}` would match `/tasks/lists`. */
export function planningRoutes(
  prefix: Mount["prefix"],
  identify: Mount["identify"],
): OpenAPIHono<ApiEnv> {
  const mount = { prefix, identify };
  const routes = new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest });
  const areas = [eventRoutes, invitationRoutes, listRoutes, taskRoutes];
  for (const areaRoutes of areas) routes.route("/", areaRoutes(mount));
  return routes;
}
