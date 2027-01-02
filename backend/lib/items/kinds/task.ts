import { tasks } from "@schema";
import { and, eq } from "void/db";

import { itemRef } from "@/lib/items/item-ref";
import { db } from "@/server/database";

import { notFound } from "../../api/not-found";
import { agentName } from "../agent-name";
import { agentSlug } from "../agent-slug";
import { AREA_CRUMBS } from "../area-crumbs";
import type { ItemContext } from "../context";
import type { KindItem } from "../item";
import { itemCrumb } from "../item-crumb";
import { loadList } from "../load-list";
import { mayChange } from "../may-change";
import { queryText } from "../query-text";

/** A task of a list the asker may open. */
export async function taskItem(ctx: ItemContext, id: string): Promise<KindItem> {
  const [task] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.workspaceId, ctx.workspaceId), eq(tasks.id, id)))
    .limit(1);
  if (!task) throw notFound();
  const list = await loadList(ctx, task.listId);
  const assignee = task.assigneeAgentId
    ? await agentName(ctx.workspaceId, task.assigneeAgentId)
    : "Unassigned";
  const viewer = list.teamId ? ctx.caller.agentId : list.ownerAgentId;
  const agent = await agentSlug(ctx.workspaceId, viewer);
  const parent = itemCrumb(list.name, itemRef("list", list.id));
  return {
    title: task.title,
    subtitle: `Task in ${list.name}`,
    area: "tasks",
    nativePath: `/tasks${queryText({ agent, list: list.id, task: task.id })}`,
    parent,
    breadcrumbs: [AREA_CRUMBS.tasks, parent],
    details: [
      { label: "Status", value: task.status.replace("_", " ") },
      { label: "Priority", value: task.priority },
      { label: "Due", value: task.dueDate ?? "No due date" },
      { label: "Assignee", value: assignee },
      ...(task.notes ? [{ label: "Notes", value: task.notes }] : []),
    ],
    chips: [{ label: "list", value: list.name }],
    comment: mayChange(ctx),
  };
}
