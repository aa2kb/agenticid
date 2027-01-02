/**
 * The console's way into the Teams API and the agent profile: the same routes as /v1, but the caller is the signed-in
 * person (a workspace admin, or a read-only member), optionally answering for one agent (`?agent=<slug>`, admins only).
 * Anything an agent cannot do with its key, the person cannot do here.
 */
import { OpenAPIHono } from "@hono/zod-openapi";

import { apiNotFound } from "../api/api-not-found";
import { onApiError } from "../api/on-api-error";
import type { ApiEnv } from "../api/route";
import { workspaceRoutes } from "../workspace/routes";
import type { Caller } from "./caller";
import { ConsoleCaller } from "./console-caller";
import { consoleIdentity } from "./console-identity";
import { teamRoutes } from "./routes";

const app = new OpenAPIHono<ApiEnv>();
app.route("/", teamRoutes("/api", consoleIdentity));
app.route("/", workspaceRoutes("/api", consoleIdentity, false));
app.notFound(apiNotFound);
app.onError(onApiError);

/** Answers a team, profile or workspace request of the console for the signed-in person. */
export const consoleTeams = async (request: Request, caller: Caller): Promise<Response> =>
  app.fetch(request, new ConsoleCaller(caller));
