/**
 * The Databases API, written once and mounted twice: /v1/databases… for agent keys and /api/databases… for the
 * console (Clerk session plus the agent the person is acting as). Both call the same services, so both enforce the
 * same permissions. Every operation has a command in the `agenticid` CLI.
 */
import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import { keyIdentity } from "../api/key-identity";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { databaseItemRoutes } from "./database-routes";
import { fieldRoutes } from "./field-routes";
import { rowRoutes } from "./row-routes";
import { sharingRoutes } from "./sharing-routes";
import { storageRoutes } from "./storage-routes";
import { tableRoutes } from "./table-routes";
import { timelineRoutes } from "./timeline-routes";

/** Every agent key may use Databases: what it can see and do comes from the grants it has, not from a key scope. */
export const keyDatabaseIdentity: Mount["identify"] = keyIdentity;

/**
 * Every route of Databases under `prefix` ("/v1" or "/api"). `identify` sets the calling agent as `actor`.
 */
export function databaseRoutes(
  prefix: Mount["prefix"],
  identify: Mount["identify"],
): OpenAPIHono<ApiEnv> {
  const mount = { prefix, identify };
  const app = new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest });
  app.route("/", databaseItemRoutes(mount));
  app.route("/", storageRoutes(mount));
  app.route("/", tableRoutes(mount));
  app.route("/", fieldRoutes(mount));
  app.route("/", rowRoutes(mount));
  app.route("/", timelineRoutes(mount));
  app.route("/", sharingRoutes(mount));
  return app;
}
