import { agents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import { ApiProblemError } from "../api/problem";
import { ADMIN_ROLE } from "../session-claims";
import { workspaceForOrg } from "../workspaces";
import type { Caller } from "./caller";

export type Session = { userId: string; orgId: string | null; orgRole: string | null };

/** The active agent an admin answers for; 404 when the slug names none. */
async function actingAgent(workspaceId: string, slug: string): Promise<string> {
  const [agent] = await db
    .select({ id: agents.id, status: agents.status })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.slug, slug)))
    .limit(1);
  if (agent?.status !== "active") throw notFound();
  return agent.id;
}

/**
 * The signed-in person of the console, from the verified session: a workspace admin (org:admin) or a read-only member. A
 * workspace admin may act as one active agent (?agent=<slug>) to answer for it, such as accepting its invitation.
 */
export async function callerForSession(session: Session, actAs?: string): Promise<Caller> {
  const workspace = await workspaceForOrg(session.orgId);
  if (!workspace) throw new ApiProblemError(403, "forbidden", "This team is not available");
  const admin = session.orgRole === ADMIN_ROLE;
  if (actAs && !admin) {
    throw new ApiProblemError(403, "forbidden", "Only a workspace admin can act as an agent");
  }
  return {
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    mailDomain: workspace.mailDomain,
    agentId: actAs ? await actingAgent(workspace.id, actAs) : null,
    admin,
    keyAdmin: admin,
    readAll: true,
    actorType: "member",
    actorId: session.userId,
  };
}
