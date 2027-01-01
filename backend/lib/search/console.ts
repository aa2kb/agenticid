/** The console's way into search: the same route as /v1/search, asked by the signed-in person (`?agent=<slug>` optional). */
import { OpenAPIHono } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { apiNotFound, onApiError } from "../api/app";
import { ApiProblem } from "../api/problem";
import type { ApiEnv } from "../api/route";
import type { Actor } from "../keys/actor";
import type { Caller } from "../teams/caller";
import { searchRoutes } from "./routes";

const identify: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const env = c.env as { actor?: Actor; caller?: Caller } | undefined;
  if (!env?.actor || !env.caller) throw new ApiProblem(401, "unauthorized", "Sign in required");
  c.set("actor", env.actor);
  c.set("caller", env.caller);
  await next();
};

const app = new OpenAPIHono<ApiEnv>();
app.route("/", searchRoutes("/api", identify, false, "console"));
app.notFound(apiNotFound);
app.onError(onApiError);

export const consoleSearch = (request: Request, asker: { actor: Actor; caller: Caller }) =>
  app.fetch(request, asker);
