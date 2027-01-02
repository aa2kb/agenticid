/** Every operation of the public agent API, as /v1 serves and documents it. */
import { OpenAPIHono } from "@hono/zod-openapi";

import { databaseRoutes, keyDatabaseIdentity } from "../databases/routes";
import { keyDriveIdentity } from "../drive/key-drive-identity";
import { driveRoutes } from "../drive/routes";
import { itemRoutes } from "../items/routes";
import { planningRoutes } from "../planning/routes";
import { rsvpRoutes } from "../planning/rsvp/routes";
import { keyRepoIdentity, repoRoutes } from "../repos/routes";
import { searchRoutes } from "../search/routes";
import { keyTeamIdentity } from "../teams/key-team-identity";
import { teamRoutes } from "../teams/routes";
import { workspaceRoutes, logoRoute } from "../workspace/routes";
import { agentRoutes } from "./agent-routes";
import { keyRoutes } from "./key-routes";
import { mailRoutes } from "./mail-routes";
import type { ApiEnv } from "./route";

export const publicRoutes = new OpenAPIHono<ApiEnv>();

publicRoutes.openAPIRegistry.registerComponent("securitySchemes", "agentKey", {
  type: "http",
  scheme: "bearer",
});
publicRoutes.route("/", agentRoutes);
publicRoutes.route("/", keyRoutes);
publicRoutes.route("/", mailRoutes);
publicRoutes.route("/", driveRoutes("/v1", keyDriveIdentity));
publicRoutes.route("/", databaseRoutes("/v1", keyDatabaseIdentity));
publicRoutes.route("/", repoRoutes("/v1", keyRepoIdentity));
publicRoutes.route("/", teamRoutes("/v1", keyTeamIdentity));
publicRoutes.route("/", planningRoutes("/v1", keyTeamIdentity));
publicRoutes.route("/", itemRoutes("/v1", keyTeamIdentity));
publicRoutes.route("/", searchRoutes("/v1", keyTeamIdentity));
publicRoutes.route("/", rsvpRoutes());
publicRoutes.route("/", workspaceRoutes("/v1", keyTeamIdentity, true));
publicRoutes.route("/", logoRoute);
