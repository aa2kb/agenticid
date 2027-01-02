import { searchEvents } from "@schema";
import { and, desc, eq } from "void/db";

import { db } from "@/server/database";

import { agentsById } from "../../teams/agents-by-id";
import type { Caller } from "../../teams/caller";
import type { ActivityEvent } from "./activity-event";
import { actorOf } from "./actor-of";
import { canViewEmail } from "./can-view-email";
import { MAX_EVENTS } from "./max-events";

/**
 * Searches the agent ran: where and through which interface, never the words searched for or what came back. Seen by the agent
 * itself and by operators (the same people who may read its mail); nobody else, so a search never tells another agent anything.
 */
export async function agentSearchEvents(
  caller: Caller,
  agent: { id: string },
): Promise<ActivityEvent[]> {
  if (!canViewEmail(caller, agent)) return [];
  const { workspaceId } = caller;
  const rows = await db
    .select()
    .from(searchEvents)
    .where(and(eq(searchEvents.workspaceId, workspaceId), eq(searchEvents.agentId, agent.id)))
    .orderBy(desc(searchEvents.createdAt), desc(searchEvents.id))
    .limit(MAX_EVENTS);
  const actorIds = rows.map(({ actorId }) => actorId);
  const people = await agentsById(workspaceId, actorIds);
  return rows.map((row) => ({
    id: `search:${row.id}`,
    type: "search",
    action: "searched",
    title: `Searched ${row.scope}`,
    at: row.createdAt.toISOString(),
    actor: actorOf(people, row),
    source: null,
    detail: { scope: row.scope, via: row.via },
  }));
}
