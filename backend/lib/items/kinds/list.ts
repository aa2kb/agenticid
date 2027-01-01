import { tasks } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { agentName } from "../agent-name";
import { agentSlug } from "../agent-slug";
import { AREA_CRUMBS } from "../area-crumbs";
import type { ItemContext } from "../context";
import type { KindItem } from "../item";
import { loadList } from "../load-list";
import { mayChange } from "../may-change";
import { queryText } from "../query-text";

/** A task list with its counts. */
export async function listItem(ctx: ItemContext, id: string): Promise<KindItem> {
  const list = await loadList(ctx, id);
  const inList = await db
    .select({ status: tasks.status })
    .from(tasks)
    .where(and(eq(tasks.workspaceId, ctx.workspaceId), eq(tasks.listId, id)));
  const owner = await agentName(ctx.workspaceId, list.ownerAgentId);
  const viewer = list.teamId ? ctx.caller.agentId : list.ownerAgentId;
  const agent = await agentSlug(ctx.workspaceId, viewer);
  return {
    title: list.name,
    subtitle: list.teamId ? "Shared task list" : `${owner}'s task list`,
    area: "tasks",
    nativePath: `/tasks${queryText({ agent, list: id })}`,
    parent: AREA_CRUMBS.tasks,
    breadcrumbs: [AREA_CRUMBS.tasks],
    details: [
      { label: "Access", value: list.teamId ? "Shared with a team" : "Personal" },
      {
        label: "Open tasks",
        value: String(inList.filter((task) => task.status !== "done").length),
      },
      { label: "All tasks", value: String(inList.length) },
      { label: "Owner", value: owner },
    ],
    chips: [{ label: "list", value: list.name }],
    comment: mayChange(ctx),
  };
}
