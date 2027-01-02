import { agents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Author } from "../agents/audit-entry";
import type { MemberSession } from "../agents/create-console-agent";
import { notFound } from "../api/not-found";
import { ApiProblemError } from "../api/problem";
import { ADMIN_ROLE } from "../session-claims";
import { workspaceForOrg } from "../workspaces";

/** The signed-in member as the author of the change, and the agent it is about. */
type ConsoleAgent = { author: Author; agent: typeof agents.$inferSelect };

/** The agent whose keys a workspace admin manages in the console; anybody else is refused. */
export async function consoleAgent(
  { userId, orgId, orgRole }: MemberSession,
  slug: string,
): Promise<ConsoleAgent> {
  const workspace = await workspaceForOrg(orgId);
  if (!workspace) throw new ApiProblemError(403, "forbidden", "This team is not available");
  if (orgRole !== ADMIN_ROLE) {
    throw new ApiProblemError(403, "forbidden", "Only team admins can manage keys");
  }
  const [agent] = await db
    .select()
    .from(agents)
    .where(and(eq(agents.workspaceId, workspace.id), eq(agents.slug, slug)))
    .limit(1);
  if (!agent) throw notFound();
  return { author: { workspaceId: workspace.id, actorType: "member", actorId: userId }, agent };
}
