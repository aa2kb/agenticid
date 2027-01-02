/**
 * The console's way into the Repositories API: the same routes as /v1, for the signed-in person as themself. What they
 * own and what is shared with them is theirs, not an agent's.
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { apiNotFound } from "../api/api-not-found";
import { onApiError } from "../api/on-api-error";
import { ApiProblemError } from "../api/problem";
import type { ApiEnv } from "../api/route";
import { signedIn } from "../api/signed-in";
import type { Actor } from "../keys/actor";
import { repoRoutes } from "./routes";

const identify: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const { actor } = signedIn(c.env);
  if (!actor) throw new ApiProblemError(401, "unauthorized", "Sign in required");
  c.set("actor", actor);
  await next();
};

const app = new OpenAPIHono<ApiEnv>();
app.route("/", repoRoutes("/api", identify));
app.notFound(apiNotFound);
app.onError(onApiError);

/** Answers a request to /api/repos… for this person. */
export const consoleRepos = async (request: Request, actor: Actor): Promise<Response> =>
  app.fetch(request, { actor });
