/**
 * The console's way into the Databases API: the same routes as /v1, but the caller is the signed-in person acting as
 * one agent of their workspace (`?agent=<slug>`). Anything an agent cannot do with its key, the person cannot do here.
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { apiNotFound, onApiError } from "../api/app";
import { ApiProblem } from "../api/problem";
import type { ApiEnv } from "../api/route";
import { consoleActor as driveConsoleActor } from "../drive/console";
import type { Actor } from "../keys/actor";
import { databaseRoutes } from "./routes";

const identify: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const actor = (c.env as { actor?: Actor } | undefined)?.actor;
  if (!actor) throw new ApiProblem(401, "unauthorized", "Sign in required");
  c.set("actor", actor);
  await next();
};

const app = new OpenAPIHono<ApiEnv>();
app.route("/", databaseRoutes("/api", identify, false));
app.notFound(apiNotFound);
app.onError(onApiError);

/** The agent the person acts as, plus the person themself, so grants to them apply too. */
export async function consoleActor(
  orgId: string | null,
  slug: string | undefined,
  userId: string,
): Promise<Actor> {
  return { ...(await driveConsoleActor(orgId, slug)), userId };
}
export const consoleDatabases = (request: Request, actor: Actor) => app.fetch(request, { actor });
