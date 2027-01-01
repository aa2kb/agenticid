import { agents } from "@schema";
import { and, asc, eq } from "void/db";

import { db } from "@/server/database";

import type { Actor } from "../keys/actor";
import type { Caller } from "../teams/caller";
import type { ItemContext } from "./context";

const MAX_CANDIDATES = 60;

/** The agents the person may act as: the one the page already uses first, then the workspace's other active agents. */
async function actingAgents(actor: Actor): Promise<string[]> {
  const rows = await db
    .select({ id: agents.id })
    .from(agents)
    .where(and(eq(agents.workspaceId, actor.workspaceId), eq(agents.status, "active")))
    .orderBy(asc(agents.slug))
    .limit(MAX_CANDIDATES);
  const ids = rows.map((row) => row.id);
  return actor.agentId ? [actor.agentId, ...ids.filter((id) => id !== actor.agentId)] : ids;
}

/** The console's person: `actor.userId` is set, `actor.agentId` is the agent named by ?agent (or empty). */
export function consoleContext(actor: Actor, caller: Caller): ItemContext {
  const userId = actor.userId ?? caller.actorId;
  return {
    workspaceId: actor.workspaceId,
    workspaceSlug: actor.workspaceSlug,
    caller,
    userId,
    me: { type: "member", id: userId },
    console: true,
    agentId: actor.agentId || null,
    candidates: async () => actingAgents(actor),
  };
}
