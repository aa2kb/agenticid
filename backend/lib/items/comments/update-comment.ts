import { itemComments } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblem, notFound } from "../../api/problem";
import { editComment } from "../../databases/timeline";
import type { ItemContext } from "../context";
import type { RowPlace } from "../row-place";
import { checkOwnComment } from "./check-own-comment";
import { cleanBody } from "./clean-body";
import type { ItemComment, StoredComment } from "./item-comment";
import { openComment } from "./open-comment";
import { presentComment } from "./present-comment";
import { rowComment } from "./row-comment";
import { rowComments } from "./row-comments";

type Edit = { commentId: string; body: string };

/** Edits a comment in the own timeline of a row's database, as the agent of the key. */
async function editInRow(
  ctx: ItemContext,
  row: RowPlace,
  { commentId, body }: Edit,
): Promise<StoredComment> {
  if (ctx.console) {
    throw new ApiProblem(403, "forbidden", "Edit this comment in the row's Timeline");
  }
  const who = { workspaceId: ctx.workspaceId, agentId: ctx.me.id };
  const comments = await rowComments(who, row);
  if (!comments.some(({ id }) => id === commentId)) throw notFound();
  return rowComment(await editComment(who, row.databaseId, commentId, { body }));
}

/** Changes the text of the asker's own comment. */
export async function updateComment(
  ctx: ItemContext,
  commentId: string,
  input: { body: string; ref?: string | undefined },
): Promise<ItemComment> {
  const opened = await openComment(ctx, commentId, input.ref);
  const { item } = opened;
  const body = cleanBody(input.body);
  if (!opened.central) {
    return presentComment(ctx, item, await editInRow(ctx, opened.row, { commentId, body }));
  }
  checkOwnComment(ctx, { item, comment: opened.central, change: "edit" });
  const editedAt = new Date();
  await db
    .update(itemComments)
    .set({ body, editedAt })
    .where(and(eq(itemComments.workspaceId, ctx.workspaceId), eq(itemComments.id, commentId)));
  return presentComment(ctx, item, { ...opened.central, body, editedAt: editedAt.getTime() });
}
