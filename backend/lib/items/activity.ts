/**
 * The comments an agent wrote, as activity on its profile (type `comment`). They come from `item_comments`, the one table of
 * comments, and are checked when read: a comment shows only to a viewer who can open its item now, so losing access hides it
 * and gaining access shows it. Comments in a database row's own timeline show under Database activity, as before.
 */
import { itemComments } from "@schema";
import { and, desc, eq, isNull } from "void/db";

import { parseRef } from "@/lib/items/parse-ref";
import { db } from "@/server/database";

import type { ActivityEvent } from "../agents/activity/activity-event";
import { nullWhenRefused } from "../api/null-when-refused";
import { agentsById } from "../teams/agents-by-id";
import type { Caller } from "../teams/caller";
import type { ResolvedItem } from "./item";
import { resolveItem } from "./resolve";
import { viewerContext } from "./viewer-context";

const MAX_COMMENTS = 500;
/** Items opened per request, so one profile never costs hundreds of lookups. */
const MAX_ITEMS = 60;
const EXCERPT = 160;

type CommentRow = typeof itemComments.$inferSelect;

const excerptOf = (body: string): string =>
  body.length > EXCERPT ? `${body.slice(0, EXCERPT)}…` : body;

/** The items of these refs that the viewer can open now. */
async function openItems(
  caller: Caller,
  refs: ReadonlySet<string>,
): Promise<Map<string, ResolvedItem>> {
  const ctx = viewerContext(caller);
  const opened = new Map<string, ResolvedItem>();
  for (const text of [...refs].slice(0, MAX_ITEMS)) {
    const ref = parseRef(text);
    const item = ref && (await resolveItem(ctx, ref).catch(nullWhenRefused));
    if (item) opened.set(text, item);
  }
  return opened;
}

const commentEvent = (
  comment: CommentRow,
  item: ResolvedItem,
  actor: ActivityEvent["actor"],
): ActivityEvent => ({
  id: `comment:${comment.id}`,
  type: "comment",
  action: comment.parentId ? "reply.added" : "comment.added",
  title: `${comment.parentId ? "Replied on" : "Commented on"} ${item.title}`,
  at: comment.createdAt.toISOString(),
  actor,
  source: `/v1/items/resolve?ref=${encodeURIComponent(item.ref)}`,
  detail: {
    ref: item.ref,
    url: item.url,
    itemTitle: item.title,
    kind: item.kind,
    commentId: comment.id,
    parentId: comment.parentId,
    excerpt: excerptOf(comment.body),
  },
});

/** The comments of an agent that the viewer may see, newest first. */
export async function commentEvents(
  caller: Caller,
  agent: { id: string },
): Promise<ActivityEvent[]> {
  const byAgent = and(
    eq(itemComments.workspaceId, caller.workspaceId),
    eq(itemComments.authorType, "agent"),
    eq(itemComments.authorId, agent.id),
    isNull(itemComments.removedAt),
  );
  const comments = await db
    .select()
    .from(itemComments)
    .where(byAgent)
    .orderBy(desc(itemComments.createdAt), desc(itemComments.id))
    .limit(MAX_COMMENTS);
  if (comments.length === 0) return [];
  const items = await openItems(caller, new Set(comments.map(({ itemRef }) => itemRef)));
  const people = await agentsById(caller.workspaceId, [agent.id]);
  const name = people.get(agent.id)?.displayName ?? null;
  const actor: ActivityEvent["actor"] = { type: "agent", id: agent.id, name };
  return comments.flatMap((comment) => {
    const item = items.get(comment.itemRef);
    return item ? [commentEvent(comment, item, actor)] : [];
  });
}
