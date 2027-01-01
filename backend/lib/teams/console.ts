/**
 * The console's way into the Teams API and the agent profile: the same routes as /v1, but the caller is the signed-in
 * person (a workspace admin, or a read-only member), optionally answering for one agent (`?agent=<slug>`, admins only).
 * Anything an agent cannot do with its key, the person cannot do here.
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { apiNotFound, onApiError } from "../api/app";
import { ApiProblem } from "../api/problem";
import type { ApiEnv } from "../api/route";
import { workspaceRoutes } from "../workspace/routes";
import type { Caller } from "./caller";
import { teamRoutes } from "./routes";

const identify: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const caller = (c.env as { caller?: Caller } | undefined)?.caller;
  if (!caller) throw new ApiProblem(401, "unauthorized", "Sign in required");
  c.set("caller", caller);
  await next();
};

const app = new OpenAPIHono<ApiEnv>();
app.route("/", teamRoutes("/api", identify, false));
app.route("/", workspaceRoutes("/api", identify, false));
app.notFound(apiNotFound);
app.onError(onApiError);

export const consoleTeams = (request: Request, caller: Caller) => app.fetch(request, { caller });
