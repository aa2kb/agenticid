import type { ItemContext } from "../context";
import type { ResolvedItem } from "../item";
import { authorNames } from "./author-names";
import { isOwnComment } from "./is-own-comment";
import type { ItemComment, StoredComment } from "./item-comment";

/** What the asker may do with a comment now: its author may change it while they may still comment on the item. */
function rights(ctx: ItemContext, item: ResolvedItem, comment: StoredComment): ItemComment["can"] {
  const own = item.access.comment && isOwnComment(ctx, comment) && !comment.removed;
  // A comment kept in a database's own timeline is changed there by its author's key; a console person edits it in the row's Timeline.
  const change = own && (comment.storedIn !== "row" || !ctx.console);
  return { edit: change, remove: change };
}

/** Comments of an item as the API answers them, with the name of each author. */
export async function presentComments(
  ctx: ItemContext,
  item: ResolvedItem,
  comments: readonly StoredComment[],
): Promise<ItemComment[]> {
  const nameOf = await authorNames(ctx.workspaceId, comments);
  return comments.map((comment) => ({
    id: comment.id,
    ref: item.ref,
    parentId: comment.parentId,
    author: { ...comment.author, name: nameOf(comment) },
    body: comment.removed ? "" : comment.body,
    createdAt: new Date(comment.createdAt).toISOString(),
    editedAt: comment.editedAt === null ? null : new Date(comment.editedAt).toISOString(),
    removed: comment.removed,
    can: rights(ctx, item, comment),
  }));
}
