/**
 * The console's way into the Drive API: the same routes as /v1, but the caller is the signed-in person acting as one
 * agent of their workspace (`?agent=<slug>`). Anything an agent cannot do with its key, the person cannot do here.
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { apiNotFound } from "../api/api-not-found";
import { onApiError } from "../api/on-api-error";
import { ApiProblemError } from "../api/problem";
import type { ApiEnv } from "../api/route";
import { signedIn } from "../api/signed-in";
import type { Actor } from "../keys/actor";
import { driveRoutes } from "./routes";

const identify: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const { actor } = signedIn(c.env);
  if (!actor) throw new ApiProblemError(401, "unauthorized", "Sign in required");
  c.set("actor", actor);
  await next();
};

const app = new OpenAPIHono<ApiEnv>();
app.route("/", driveRoutes("/api", identify));
app.notFound(apiNotFound);
app.onError(onApiError);

/** Answers a request to /api/drives… for the agent the person acts as. */
export const consoleDrive = async (request: Request, actor: Actor): Promise<Response> =>
  app.fetch(request, { actor });
