import { agents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import { ApiProblemError } from "../api/problem";
import type { Actor } from "../keys/actor";
import { DRIVE_SELF, MAIL_SELF } from "../keys/scopes";
import { workspaceForOrg } from "../workspaces";

/** The active agent of this workspace with this slug. */
async function findAgentId(workspaceId: string, slug: string): Promise<string> {
  const [agent] = await db
    .select({ id: agents.id, status: agents.status })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.slug, slug)))
    .limit(1);
  if (agent?.status !== "active") throw notFound();
  return agent.id;
}

/** The agent the person acts as: an active agent of the session's workspace. */
export async function consoleActor(orgId: string | null, slug: string | undefined): Promise<Actor> {
  const workspace = await workspaceForOrg(orgId);
  if (!workspace) throw new ApiProblemError(403, "forbidden", "This team is not available");
  if (!slug) {
    const message = "Say which agent you are acting as (?agent=<slug>)";
    throw new ApiProblemError(400, "agent_required", message);
  }
  return {
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    mailDomain: workspace.mailDomain,
    agentId: await findAgentId(workspace.id, slug),
    keyId: "",
    scopes: [MAIL_SELF, DRIVE_SELF],
  };
}
