/**
 * The console's way into the Calendar and Tasks API: the same routes as /v1, but the caller is the signed-in person
 * (a workspace admin, or a read-only member). `?agent=<slug>` names whose calendar or tasks, as in /v1. Anything an agent
 * cannot do with its key, the person cannot do here.
 */
import { OpenAPIHono } from "@hono/zod-openapi";

import { apiNotFound } from "../api/api-not-found";
import { onApiError } from "../api/on-api-error";
import type { ApiEnv } from "../api/route";
import type { Caller } from "../teams/caller";
import { ConsoleCaller } from "../teams/console-caller";
import { consoleIdentity } from "../teams/console-identity";
import { planningRoutes } from "./routes";

const app = new OpenAPIHono<ApiEnv>();
app.route("/", planningRoutes("/api", consoleIdentity));
app.notFound(apiNotFound);
app.onError(onApiError);

/** Answers a Calendar or Tasks request of the console for the signed-in person. */
export const consolePlanning = async (request: Request, caller: Caller): Promise<Response> =>
  app.fetch(request, new ConsoleCaller(caller));
