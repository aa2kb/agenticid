import { itemComments } from "@schema";
import { and, asc, eq } from "void/db";

import type { ItemRef } from "@/lib/items/item-ref";
import { refString } from "@/lib/items/ref-string";
import { db } from "@/server/database";

import type { ItemContext } from "../context";
import { rowPlace } from "../row-place";
import { viaAgents } from "../via-agents";
import { centralComment } from "./central-comment";
import type { StoredComment } from "./item-comment";
import { rowComments } from "./row-comments";

const MAX_READ = 1000;

const oldestFirst = (left: StoredComment, right: StoredComment): number =>
  left.createdAt - right.createdAt || (left.id < right.id ? -1 : 1);

/** Every comment of the item, oldest first: the central ones and, for a row, the ones in the database's own timeline. */
export async function loadComments(ctx: ItemContext, ref: ItemRef): Promise<StoredComment[]> {
  const ofItem = and(
    eq(itemComments.workspaceId, ctx.workspaceId),
    eq(itemComments.itemRef, refString(ref)),
  );
  const central = await db
    .select()
    .from(itemComments)
    .where(ofItem)
    .orderBy(asc(itemComments.createdAt), asc(itemComments.id))
    .limit(MAX_READ);
  const comments = central.map((row) => centralComment(row));
  if (ref.kind !== "row") return comments.toSorted(oldestFirst);
  const inRow = await viaAgents(ctx, async (who) => rowComments(who, rowPlace(ref)));
  return [...comments, ...inRow.value].toSorted(oldestFirst);
}
