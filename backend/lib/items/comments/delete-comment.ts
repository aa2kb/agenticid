import { itemComments } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../../api/problem";
import { removeComment } from "../../databases/remove-comment";
import type { ItemContext } from "../context";
import { checkOwnComment } from "./check-own-comment";
import { checkRowComment } from "./check-row-comment";
import { openComment } from "./open-comment";

/** Removes the asker's own comment: its text is deleted and the replies to it stay. */
export async function deleteComment(
  ctx: ItemContext,
  commentId: string,
  rowRef?: string,
): Promise<{ id: string; removed: true }> {
  const opened = await openComment(ctx, commentId, rowRef);
  if (!opened.central) {
    if (ctx.console) {
      throw new ApiProblemError(403, "forbidden", "Remove this comment in the row's Timeline");
    }
    const who = { workspaceId: ctx.workspaceId, agentId: ctx.me.id };
    await checkRowComment(who, opened.row, commentId);
    await removeComment(who, opened.row.databaseId, commentId);
    return { id: commentId, removed: true };
  }
  checkOwnComment(ctx, { item: opened.item, comment: opened.central, change: "remove" });
  await db
    .update(itemComments)
    .set({ removedAt: new Date(), body: "" })
    .where(and(eq(itemComments.workspaceId, ctx.workspaceId), eq(itemComments.id, commentId)));
  return { id: commentId, removed: true };
}
