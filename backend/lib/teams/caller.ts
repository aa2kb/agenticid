/**
 * Who is acting on teams. Agent keys act as themselves; a key with `agents:write` is also a workspace admin. The
 * console's signed-in person is a workspace admin (org:admin) or a read-only member and acts as no agent.
 */
import { agents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblem } from "../api/problem";
import { isManager } from "../keys/access";
import type { Actor } from "../keys/actor";
import { ADMIN_ROLE } from "../session-claims";
import { workspaceForOrg } from "../workspaces";

export type Caller = {
  workspaceId: string;
  workspaceSlug: string;
  mailDomain: string;
  /** The acting agent; null for a person in the console. */
  agentId: string | null;
  /** May administer every team of the workspace. */
  admin: boolean;
  /** May see every team and its activity (admins, and the console's read-only members). */
  readAll: boolean;
  keyAdmin?: boolean;
  actorType: "agent" | "member";
  actorId: string;
};

export const callerForActor = (actor: Actor): Caller => ({
  workspaceId: actor.workspaceId,
  workspaceSlug: actor.workspaceSlug,
  mailDomain: actor.mailDomain,
  agentId: actor.agentId,
  admin: isManager(actor),
  readAll: isManager(actor) || actor.role === "admin",
  keyAdmin: actor.role === "admin",
  actorType: "agent",
  actorId: actor.agentId,
});

/** The signed-in person of the console, from the verified session. */
export async function callerForSession(
  session: { userId: string; orgId: string | null; orgRole: string | null },
  actAs?: string,
): Promise<Caller> {
  const workspace = await workspaceForOrg(session.orgId);
  if (!workspace) throw new ApiProblem(403, "forbidden", "This team is not available");
  const admin = session.orgRole === ADMIN_ROLE;
  let agentId: string | null = null;
  // A workspace admin may act as one active agent (?agent=<slug>) to answer for it, such as accepting its invitation.
  if (actAs) {
    if (!admin) {
      throw new ApiProblem(403, "forbidden", "Only a workspace admin can act as an agent");
    }
    const [agent] = await db
      .select({ id: agents.id, status: agents.status })
      .from(agents)
      .where(and(eq(agents.workspaceId, workspace.id), eq(agents.slug, actAs)))
      .limit(1);
    if (!agent || agent.status !== "active") throw new ApiProblem(404, "not_found", "Not found");
    agentId = agent.id;
  }
  return {
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    mailDomain: workspace.mailDomain,
    agentId,
    admin,
    keyAdmin: admin,
    readAll: true,
    actorType: "member",
    actorId: session.userId,
  };
}
