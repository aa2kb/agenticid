import { agents, searchEvents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { newId } from "../ids";
import type { ItemContext } from "../items/context";
import type { SearchRequest } from "./search-page";

const MAX_LABEL = 80;

async function isKnownAgent(workspaceId: string, agentId: string): Promise<boolean> {
  const known = await db
    .select({ id: agents.id })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.id, agentId)))
    .limit(1);
  return known.length > 0;
}

/** One row per search that ran: who, where and through which interface. No query, no result, no count. */
export async function recordSearch(
  ctx: ItemContext,
  scope: { label: string },
  via: SearchRequest["via"],
): Promise<void> {
  const agentId = ctx.agentId ?? "";
  if (agentId && !(await isKnownAgent(ctx.workspaceId, agentId))) return;
  await db.insert(searchEvents).values({
    id: newId("se"),
    workspaceId: ctx.workspaceId,
    actorType: ctx.me.type,
    actorId: ctx.me.id,
    agentId,
    scope: scope.label.slice(0, MAX_LABEL),
    via,
    createdAt: new Date(),
  });
}
