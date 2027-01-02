import type { ItemRef } from "@/lib/items/item-ref";

import { timeCursor } from "../../api/time-cursor";
import type { ItemContext } from "../context";
import { canonicalItem } from "./canonical-item";
import type { CommentPage, StoredComment } from "./item-comment";
import { loadComments } from "./load-comments";
import { presentComments } from "./present-comments";

const PAGE_DEFAULT = 50;
const PAGE_MAX = 100;

/** A removed comment stays only while a reply hangs from it, so the thread still reads. */
function withoutRemoved(all: StoredComment[]): StoredComment[] {
  const parents = new Set(all.filter(({ removed }) => !removed).map(({ parentId }) => parentId));
  return all.filter(({ id, removed }) => !removed || parents.has(id));
}

function afterCursor(comments: StoredComment[], cursor: string | undefined): StoredComment[] {
  if (!cursor) return comments;
  const [time, lastId] = timeCursor.decode(cursor);
  return comments.filter(
    ({ createdAt, id }) => createdAt > time || (createdAt === time && id > lastId),
  );
}

/**
 * The discussion of an item: comments and replies by people and agents, oldest first. Reading and writing both open the item
 * first, so the item's own access decides who may read and who may comment, and revoking access blocks the record and its
 * discussion at once.
 */
export async function listComments(
  ctx: ItemContext,
  input: ItemRef,
  query: { limit?: number | undefined; cursor?: string | undefined },
): Promise<CommentPage> {
  const { item, ref } = await canonicalItem(ctx, input);
  const shown = withoutRemoved(await loadComments(ctx, ref));
  const limit = Math.min(Math.max(query.limit ?? PAGE_DEFAULT, 1), PAGE_MAX);
  const rest = afterCursor(shown, query.cursor);
  const page = rest.slice(0, limit);
  const last = page.at(-1);
  return {
    item: { ref: item.ref, title: item.title, url: item.url },
    comments: await presentComments(ctx, item, page),
    next: rest.length > limit && last ? timeCursor.encode(last.createdAt, last.id) : null,
    total: shown.filter(({ removed }) => !removed).length,
    access: item.access,
  };
}
