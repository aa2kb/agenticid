import type { itemComments } from "@schema";

import type { StoredComment } from "./item-comment";

/** A comment from `item_comments`, the one table of comments on items. */
export const centralComment = (row: typeof itemComments.$inferSelect): StoredComment => ({
  id: row.id,
  parentId: row.parentId,
  author: { type: row.authorType, id: row.authorId },
  body: row.body,
  createdAt: row.createdAt.getTime(),
  editedAt: row.editedAt?.getTime() ?? null,
  removed: row.removedAt !== null,
  storedIn: "item_comments",
});
