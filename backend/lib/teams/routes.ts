/**
 * The Teams API and the agent profile, written once and mounted twice: /v1 for agent keys and /api for the console's
 * signed-in person. Both call the same services, so both enforce the same permissions.
 */
import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { directoryRoutes } from "./api/directory-routes";
import { invitationRoutes } from "./api/invitation-routes";
import { lifecycleRoutes } from "./api/lifecycle-routes";
import { memberRoutes } from "./api/member-routes";
import { profileRoutes } from "./api/profile-routes";

/** The team and agent profile routes of one mount. */
export function teamRoutes(
  prefix: Mount["prefix"],
  identify: Mount["identify"],
): OpenAPIHono<ApiEnv> {
  const mount = { prefix, identify };
  const routes = new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest });
  const areas = [directoryRoutes, memberRoutes, invitationRoutes, lifecycleRoutes, profileRoutes];
  for (const areaRoutes of areas) routes.route("/", areaRoutes(mount));
  return routes;
}
