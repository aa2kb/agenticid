/**
 * The console's way into the Repositories API: the same routes as /v1, for the signed-in person as themself. What they
 * own and what is shared with them is theirs, not an agent's.
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { apiNotFound, onApiError } from "../api/app";
import { ApiProblem } from "../api/problem";
import type { ApiEnv } from "../api/route";
import type { Actor } from "../keys/actor";
import { workspaceForOrg } from "../workspaces";
import { repoRoutes } from "./routes";

const identify: MiddlewareHandler<ApiEnv> = async (c, next) => {
  const actor = (c.env as { actor?: Actor } | undefined)?.actor;
  if (!actor) throw new ApiProblem(401, "unauthorized", "Sign in required");
  c.set("actor", actor);
  await next();
};

const app = new OpenAPIHono<ApiEnv>();
app.route("/", repoRoutes("/api", identify, false));
app.notFound(apiNotFound);
app.onError(onApiError);

export async function consolePerson(orgId: string | null, userId: string): Promise<Actor> {
  const workspace = await workspaceForOrg(orgId);
  if (!workspace) throw new ApiProblem(403, "forbidden", "This team is not available");
  return {
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    mailDomain: workspace.mailDomain,
    agentId: "",
    keyId: "",
    scopes: [],
    userId,
  };
}
export const consoleRepos = (request: Request, actor: Actor) => app.fetch(request, { actor });
