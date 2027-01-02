import { taskLists } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import { listVisibleTo } from "../planning/tasks/list-visible-to";
import type { ItemContext } from "./context";

/** A task list the asker may open; any other list gives the same 404 as a missing one. */
export async function loadList(
  ctx: ItemContext,
  id: string,
): Promise<typeof taskLists.$inferSelect> {
  const [list] = await db
    .select()
    .from(taskLists)
    .where(and(eq(taskLists.workspaceId, ctx.workspaceId), eq(taskLists.id, id)))
    .limit(1);
  if (!list) throw notFound();
  const visible = await listVisibleTo(ctx.caller, [list]);
  if (!visible.has(list.id)) throw notFound();
  return list;
}
