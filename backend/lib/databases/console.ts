/**
 * The console's way into the Databases API: the same routes as /v1, but the caller is the signed-in person acting as
 * one agent of their workspace (`?agent=<slug>`). Anything an agent cannot do with its key, the person cannot do here.
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";
import { z } from "zod";

import { isRecord } from "@/lib/is-record";

import { apiNotFound } from "../api/api-not-found";
import { onApiError } from "../api/on-api-error";
import { ApiProblemError } from "../api/problem";
import type { ApiEnv } from "../api/route";
import type { Actor } from "../keys/actor";
import { databaseRoutes } from "./routes";

/** What consoleDatabases passes with the request. Nothing in the request itself can name an actor. */
const passedEnv = z.object({ actor: z.custom<Actor>(isRecord) });

const identify: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const passed = passedEnv.safeParse(c.env);
  if (!passed.success) throw new ApiProblemError(401, "unauthorized", "Sign in required");
  c.set("actor", passed.data.actor);
  await next();
};

const app = new OpenAPIHono<ApiEnv>();
app.route("/", databaseRoutes("/api", identify));
app.notFound(apiNotFound);
app.onError(onApiError);

/** Answers a console request to the Databases API as this actor. */
export const consoleDatabases = async (request: Request, actor: Actor): Promise<Response> =>
  app.fetch(request, { actor });
