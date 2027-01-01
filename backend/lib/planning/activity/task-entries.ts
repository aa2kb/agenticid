import type { Caller } from "../../teams/caller";
import { listVisibleTo } from "../tasks/list-visible-to";
import { recordsForActivity } from "../tasks/records-for-activity";
import type { ListRow, TaskRow } from "../tasks/task-row";
import type { ActivityEntry, PlanningRow } from "./activity-entry";

const TITLES: Readonly<Record<string, string>> = {
  created: "Created task",
  updated: "Updated task",
  completed: "Completed task",
  reopened: "Reopened task",
  list_created: "Created list",
  list_renamed: "Renamed list",
};

const titleOf = (action: string, name: string): string => `${TITLES[action] ?? action}: ${name}`;

const listEntry = (action: string, { id, name }: ListRow): ActivityEntry => ({
  type: "tasks",
  title: titleOf(action, name),
  source: `/v1/tasks/lists/${id}`,
  detail: { list: { id, name } },
});

const taskEntry = (
  action: string,
  { id, title, status }: TaskRow,
  list: ListRow,
): ActivityEntry => ({
  type: "tasks",
  title: titleOf(action, title),
  source: `/v1/tasks/${id}`,
  detail: { list: { id: list.id, name: list.name }, task: { id, title, status } },
});

/** The task and list actions whose record still exists in a list the caller may open now, by the id of the action. */
export async function taskEntries(
  caller: Caller,
  rows: PlanningRow[],
): Promise<ReadonlyMap<string, ActivityEntry>> {
  const actions = rows.filter((row) => row.kind === "tasks");
  const records = await recordsForActivity(
    caller.workspaceId,
    actions.map((row) => row.recordId),
  );
  const visible = await listVisibleTo(caller, [...records.lists.values()]);
  const entries = new Map<string, ActivityEntry>();
  for (const { id, action, recordId } of actions) {
    const task = records.tasks.get(recordId);
    const list = records.lists.get(task?.listId ?? recordId);
    if (!list || !visible.has(list.id)) continue;
    entries.set(id, task ? taskEntry(action, task, list) : listEntry(action, list));
  }
  return entries;
}
