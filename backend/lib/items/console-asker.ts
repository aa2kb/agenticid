import { agents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";
import { callerForSession } from "../teams/caller-for-session";
import type { Session } from "../teams/caller-for-session";
import { Asker } from "./asker";

/** The id of an active agent of the workspace, or "" when the slug names none. */
async function activeAgentId(workspaceId: string, slug: string): Promise<string> {
  const [agent] = await db
    .select({ id: agents.id, status: agents.status })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.slug, slug)))
    .limit(1);
  return agent?.status === "active" ? agent.id : "";
}

/**
 * The person as an asker: their workspace, role and (optionally) the agent the page already acts as. Databases and Drive
 * answer to an agent the person may act as: that one first, then the workspace's other active agents.
 */
export async function consoleAsker(
  session: Session,
  agentSlug: string | undefined,
): Promise<Asker> {
  const caller = await callerForSession(session).catch((error: unknown) => {
    if (error instanceof ApiProblemError && error.status === 403) {
      throw new ApiProblemError(403, "forbidden", "This workspace is not available");
    }
    throw error;
  });
  const { workspaceId, workspaceSlug, mailDomain } = caller;
  const agentId = agentSlug ? await activeAgentId(workspaceId, agentSlug) : "";
  const person = { keyId: "", scopes: [], userId: session.userId };
  return new Asker({ workspaceId, workspaceSlug, mailDomain, agentId, ...person }, caller);
}
