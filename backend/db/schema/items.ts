/** Comments on workspace items. */
import { index, pgTable, text } from "drizzle-orm/pg-core";

import { epoch } from "./epoch.ts";
import { workspaces } from "./workspaces.ts";

/**
 * Comments and replies on any workspace item (docs/specs/2026-12-14-permanent-item-links.md). `item_ref` is the item's
 * canonical ref (`row/db_1/orders/rw_9`), made only of ids that never change, so a rename or a move keeps the discussion
 * with the item. Access is never stored here: it is the item's own access, checked each time a comment is read or written.
 * A removed comment keeps its row (its replies stay in place) and loses its text.
 */
export const itemComments = pgTable(
  "item_comments",
  {
    id: text("id").primaryKey(), // ic_…
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    itemKind: text("item_kind").notNull(),
    itemRef: text("item_ref").notNull(),
    /** The top-level comment a reply belongs to; null for a top-level comment. One level of replies. */
    parentId: text("parent_id"),
    authorType: text("author_type", { enum: ["agent", "member"] }).notNull(),
    /** An agent id, or a users.id for a person of the workspace. */
    authorId: text("author_id").notNull(),
    body: text("body").notNull(),
    createdAt: epoch("created_at").notNull(),
    editedAt: epoch("edited_at"),
    removedAt: epoch("removed_at"),
  },
  (t) => [
    index("item_comments_item").on(t.workspaceId, t.itemRef, t.createdAt),
    index("item_comments_author").on(t.workspaceId, t.authorType, t.authorId, t.createdAt),
  ],
);
