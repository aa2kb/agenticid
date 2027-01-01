import { agents, users, workspaces } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { clerkStanding } from "./clerk-standing";
import type { OwnerStanding, Who } from "./model";

async function agentStanding(who: Who): Promise<OwnerStanding> {
  const [agent] = await db
    .select({ status: agents.status })
    .from(agents)
    .where(and(eq(agents.workspaceId, who.workspaceId), eq(agents.id, who.id)))
    .limit(1);
  return agent?.status === "active" ? "active" : "inactive";
}

async function personStanding(userId: string, orgId: string | null): Promise<OwnerStanding> {
  const [user] = await db
    .select({ clerkUserId: users.clerkUserId, banned: users.banned, deleted: users.deletedAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user?.clerkUserId || !orgId) return "inactive";
  if (user.banned || user.deleted) return "account";
  return clerkStanding(user.clerkUserId, orgId);
}

/** Whether the owner of a Git token may still use it: the workspace and the agent or person are checked on every request. */
export async function ownerStanding(who: Who): Promise<OwnerStanding> {
  const [workspace] = await db
    .select({ status: workspaces.status, orgId: workspaces.clerkOrgId })
    .from(workspaces)
    .where(eq(workspaces.id, who.workspaceId))
    .limit(1);
  if (workspace?.status !== "active") return "inactive";
  return who.type === "agent" ? agentStanding(who) : personStanding(who.id, workspace.orgId);
}
