/** The console's way into search: the same route as /v1/search, asked by the signed-in person (`?agent=<slug>` optional). */
import { OpenAPIHono } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { apiNotFound } from "../api/api-not-found";
import { onApiError } from "../api/on-api-error";
import { ApiProblemError } from "../api/problem";
import type { ApiEnv } from "../api/route";
import { signedIn } from "../api/signed-in";
import type { Actor } from "../keys/actor";
import type { Caller } from "../teams/caller";
import { searchRoutes } from "./routes";

const identify: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const { actor, caller } = signedIn(c.env);
  if (!actor || !caller) throw new ApiProblemError(401, "unauthorized", "Sign in required");
  c.set("actor", actor);
  c.set("caller", caller);
  await next();
};

const app = new OpenAPIHono<ApiEnv>();
app.route("/", searchRoutes("/api", identify));
app.notFound(apiNotFound);
app.onError(onApiError);

/** Answers a search of the signed-in person. */
export const consoleSearch = async (
  request: Request,
  asker: { actor: Actor; caller: Caller },
): Promise<Response> => app.fetch(request, asker);
