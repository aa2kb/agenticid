import { OpenAPIHono } from "@hono/zod-openapi";
/**
 * The console's way into the Drive API: the same routes as /v1, but the caller is the signed-in person acting as one
 * agent of their workspace (`?agent=<slug>`). Anything an agent cannot do with its key, the person cannot do here.
 */
import { agents } from "@schema";
import type { MiddlewareHandler } from "hono";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { apiNotFound, onApiError } from "../api/app";
import { ApiProblem } from "../api/problem";
import type { ApiEnv } from "../api/route";
import type { Actor } from "../keys/actor";
import { DRIVE_SELF, MAIL_SELF } from "../keys/scopes";
import { workspaceForOrg } from "../workspaces";
import { driveRoutes } from "./routes";

const identify: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const actor = (c.env as { actor?: Actor } | undefined)?.actor;
  if (!actor) throw new ApiProblem(401, "unauthorized", "Sign in required");
  c.set("actor", actor);
  await next();
};

const app = new OpenAPIHono<ApiEnv>();
app.route("/", driveRoutes("/api", identify, false));
app.notFound(apiNotFound);
app.onError(onApiError);

/** The agent the person acts as: an active agent of the session's workspace. */
export async function consoleActor(orgId: string | null, slug: string | undefined): Promise<Actor> {
  const workspace = await workspaceForOrg(orgId);
  if (!workspace) throw new ApiProblem(403, "forbidden", "This team is not available");
  if (!slug) {
    throw new ApiProblem(
      400,
      "agent_required",
      "Say which agent you are acting as (?agent=<slug>)",
    );
  }
  const [agent] = await db
    .select({ id: agents.id, status: agents.status })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspace.id), eq(agents.slug, slug)))
    .limit(1);
  if (!agent || agent.status !== "active") throw new ApiProblem(404, "not_found", "Not found");
  return {
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    mailDomain: workspace.mailDomain,
    agentId: agent.id,
    keyId: "",
    scopes: [MAIL_SELF, DRIVE_SELF],
  };
}

export const consoleDrive = (request: Request, actor: Actor) => app.fetch(request, { actor });
