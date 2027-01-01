import { itemComments } from "@schema";
import { and, eq, sql } from "void/db";
import type { SQL } from "void/db";

/** Now, or one millisecond after the item's newest comment: an item's comments keep the order they were written in. */
export function nextCommentTime(workspaceId: string, itemRef: string): SQL {
  const onItem = and(eq(itemComments.workspaceId, workspaceId), eq(itemComments.itemRef, itemRef));
  return sql`GREATEST(${Date.now()}::bigint, (SELECT COALESCE(MAX(${itemComments.createdAt}), 0) + 1 FROM ${itemComments} WHERE ${onItem}))`;
}
