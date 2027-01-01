/**
 * The console's way into the item links API: the same routes as /v1, but the asker is the signed-in person. Databases and
 * Drive answer to an agent the person may act as (`?agent=<slug>` first, then the workspace's other active agents).
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import { agents } from "@schema";
import type { MiddlewareHandler } from "hono";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { apiNotFound, onApiError } from "../api/app";
import { ApiProblem } from "../api/problem";
import type { ApiEnv } from "../api/route";
import type { Actor } from "../keys/actor";
import { callerForSession } from "../teams/caller";
import type { Caller } from "../teams/caller";
import { itemRoutes } from "./routes";

const identify: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const env = c.env as { actor?: Actor; caller?: Caller } | undefined;
  if (!env?.actor || !env.caller) throw new ApiProblem(401, "unauthorized", "Sign in required");
  c.set("actor", env.actor);
  c.set("caller", env.caller);
  await next();
};

const app = new OpenAPIHono<ApiEnv>();
app.route("/", itemRoutes("/api", identify, false));
app.notFound(apiNotFound);
app.onError(onApiError);

/** The person as an asker: their workspace, role and (optionally) the agent the page already acts as. */
export async function consoleAsker(
  session: { userId: string; orgId: string | null; orgRole: string | null },
  agentSlug: string | undefined,
): Promise<{ actor: Actor; caller: Caller }> {
  const caller = await callerForSession(session).catch((error) => {
    if (error instanceof ApiProblem && error.status === 403) {
      throw new ApiProblem(403, "forbidden", "This workspace is not available");
    }
    throw error;
  });
  let agentId = "";
  if (agentSlug) {
    const [a] = await db
      .select({ id: agents.id, status: agents.status })
      .from(agents)
      .where(and(eq(agents.workspaceId, caller.workspaceId), eq(agents.slug, agentSlug)))
      .limit(1);
    if (a?.status === "active") agentId = a.id;
  }
  return {
    actor: {
      workspaceId: caller.workspaceId,
      workspaceSlug: caller.workspaceSlug,
      mailDomain: caller.mailDomain,
      agentId,
      keyId: "",
      scopes: [],
      userId: session.userId,
    },
    caller,
  };
}

export const consoleItems = (request: Request, asker: { actor: Actor; caller: Caller }) =>
  app.fetch(request, asker);
