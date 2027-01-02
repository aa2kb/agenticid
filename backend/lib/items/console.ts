/** The console's way into the item links API: the same routes as /v1, but the asker is the signed-in person. */
import { OpenAPIHono } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { apiNotFound } from "../api/api-not-found";
import { onApiError } from "../api/on-api-error";
import { ApiProblemError } from "../api/problem";
import type { ApiEnv } from "../api/route";
import { Asker } from "./asker";
import { itemRoutes } from "./routes";

const identify: MiddlewareHandler<ApiEnv> = async (c, next) => {
  if (!(c.env instanceof Asker)) throw new ApiProblemError(401, "unauthorized", "Sign in required");
  c.set("actor", c.env.actor);
  c.set("caller", c.env.caller);
  await next();
};

const app = new OpenAPIHono<ApiEnv>();
app.route("/", itemRoutes("/api", identify));
app.notFound(apiNotFound);
app.onError(onApiError);

/** Answers an item request of the console for the signed-in person. */
export const consoleItems = async (request: Request, asker: Asker): Promise<Response> =>
  app.fetch(request, asker);
