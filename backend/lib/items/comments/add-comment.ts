import { itemComments } from "@schema";

import type { ItemRef } from "@/lib/items/item-ref";
import { db } from "@/server/database";

import { ApiProblemError } from "../../api/problem";
import { newId } from "../../ids";
import { nextCommentTime } from "../comment-time";
import type { ItemContext } from "../context";
import { canonicalItem } from "./canonical-item";
import { centralComment } from "./central-comment";
import { checkMayComment } from "./check-may-comment";
import { cleanBody } from "./clean-body";
import type { ItemComment } from "./item-comment";
import { loadComments } from "./load-comments";
import { presentComment } from "./present-comment";

/** The thread a reply joins. One level of replies: a reply to a reply joins the same thread. */
async function threadOf(ctx: ItemContext, ref: ItemRef, commentId: string): Promise<string> {
  const comments = await loadComments(ctx, ref);
  const parent = comments.find(({ id }) => id === commentId);
  if (parent && !parent.removed) return parent.parentId ?? parent.id;
  throw new ApiProblemError(422, "invalid_value", "parentId: reply to a comment of this item");
}

/** Adds a comment or a reply to an item the asker may comment on. */
export async function addComment(
  ctx: ItemContext,
  input: ItemRef,
  text: { body: string; parentId?: string | null | undefined },
): Promise<ItemComment> {
  const { item, ref } = await canonicalItem(ctx, input);
  checkMayComment(item);
  const body = cleanBody(text.body);
  const parentId = text.parentId ? await threadOf(ctx, ref, text.parentId) : null;
  const [saved] = await db
    .insert(itemComments)
    .values({
      id: newId("ic"),
      workspaceId: ctx.workspaceId,
      itemKind: ref.kind,
      itemRef: item.ref,
      parentId,
      authorType: ctx.me.type,
      authorId: ctx.me.id,
      body,
      createdAt: nextCommentTime(ctx.workspaceId, item.ref),
    })
    .returning();
  if (!saved) throw new Error("The comment was not stored");
  return presentComment(ctx, item, centralComment(saved));
}
