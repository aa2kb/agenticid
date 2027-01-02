import { itemComments } from "@schema";
import { and, eq } from "void/db";

import { parseRef } from "@/lib/items/parse-ref";
import { db } from "@/server/database";

import { notFound } from "../../api/not-found";
import type { ItemContext } from "../context";
import type { ResolvedItem } from "../item";
import { resolveItem } from "../resolve";
import { rowPlace } from "../row-place";
import type { RowPlace } from "../row-place";
import { centralComment } from "./central-comment";
import type { StoredComment } from "./item-comment";

export type OpenedComment = { item: ResolvedItem } & (
  | { central: StoredComment }
  | { central: null; row: RowPlace }
);

/**
 * Opens the comment's item first: a comment on an item the asker can no longer open does not exist for them. A comment that
 * is not in `item_comments` can only live in the own timeline of the row that `rowRef` names.
 */
export async function openComment(
  ctx: ItemContext,
  commentId: string,
  rowRef: string | undefined,
): Promise<OpenedComment> {
  const [found] = await db
    .select()
    .from(itemComments)
    .where(and(eq(itemComments.workspaceId, ctx.workspaceId), eq(itemComments.id, commentId)))
    .limit(1);
  const ref = parseRef(found?.itemRef ?? rowRef ?? "");
  if (!ref || (!found && ref.kind !== "row")) throw notFound();
  const item = await resolveItem(ctx, ref);
  return found
    ? { item, central: centralComment(found) }
    : { item, central: null, row: rowPlace(ref) };
}
