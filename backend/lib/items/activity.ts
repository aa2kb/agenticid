/**
 * The comments an agent wrote, as activity on its profile (type `comment`). They come from `item_comments`, the one table of
 * comments, and are checked when read: a comment shows only to a viewer who can open its item now, so losing access hides it
 * and gaining access shows it. Comments in a database row's own timeline show under Database activity, as before.
 */
import { itemComments } from "@schema";
import { and, desc, eq, isNull } from "void/db";

import { parseRef } from "@/lib/items/refs";
import { db } from "@/server/database";

import type { ActivityEvent } from "../agents/profile";
import { nullWhenRefused } from "../api/null-when-refused";
import type { Caller } from "../teams/caller";
import { agentsById } from "../teams/model";
import { viewerContext } from "./context";
import { resolveItem } from "./resolve";
import type { ResolvedItem } from "./resolve";

const CAP = 500;
/** Items opened per request, so one profile never costs hundreds of lookups. */
const ITEM_CAP = 60;
const EXCERPT = 160;

export async function commentEvents(
  caller: Caller,
  agent: { id: string },
): Promise<ActivityEvent[]> {
  const rows = await db
    .select()
    .from(itemComments)
    .where(
      and(
        eq(itemComments.workspaceId, caller.workspaceId),
        eq(itemComments.authorType, "agent"),
        eq(itemComments.authorId, agent.id),
        isNull(itemComments.removedAt),
      ),
    )
    .orderBy(desc(itemComments.createdAt), desc(itemComments.id))
    .limit(CAP);
  if (rows.length === 0) return [];
  const ctx = viewerContext(caller);
  const opened = new Map<string, ResolvedItem | null>();
  for (const ref of new Set(rows.map((r) => r.itemRef))) {
    if (opened.size >= ITEM_CAP) break;
    const parsed = parseRef(ref);
    opened.set(ref, parsed ? await resolveItem(ctx, parsed).catch(nullWhenRefused) : null);
  }
  const people = await agentsById(caller.workspaceId, [agent.id]);
  const actor = {
    type: "agent" as const,
    id: agent.id,
    name: people.get(agent.id)?.displayName ?? null,
  };
  const out: ActivityEvent[] = [];
  for (const r of rows) {
    const item = opened.get(r.itemRef);
    if (!item) continue;
    const reply = Boolean(r.parentId);
    out.push({
      id: `comment:${r.id}`,
      type: "comment",
      action: reply ? "reply.added" : "comment.added",
      title: `${reply ? "Replied on" : "Commented on"} ${item.title}`,
      at: r.createdAt.toISOString(),
      actor,
      source: `/v1/items/resolve?ref=${encodeURIComponent(item.ref)}`,
      detail: {
        ref: item.ref,
        url: item.url,
        itemTitle: item.title,
        kind: item.kind,
        commentId: r.id,
        parentId: r.parentId,
        excerpt: r.body.length > EXCERPT ? `${r.body.slice(0, EXCERPT)}…` : r.body,
      },
    });
  }
  return out;
}
