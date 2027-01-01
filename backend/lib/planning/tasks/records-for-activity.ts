import { taskLists, tasks } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import type { ListRow, TaskRow } from "./task-row";

type Records = { tasks: ReadonlyMap<string, TaskRow>; lists: ReadonlyMap<string, ListRow> };

const byId = <T extends { id: string }>(records: T[]): ReadonlyMap<string, T> =>
  new Map(records.map((record) => [record.id, record]));

async function findTasks(workspaceId: string, ids: string[]): Promise<TaskRow[]> {
  if (ids.length === 0) return [];
  return db
    .select()
    .from(tasks)
    .where(and(eq(tasks.workspaceId, workspaceId), inArray(tasks.id, ids)));
}

async function findLists(workspaceId: string, ids: string[]): Promise<ListRow[]> {
  if (ids.length === 0) return [];
  return db
    .select()
    .from(taskLists)
    .where(and(eq(taskLists.workspaceId, workspaceId), inArray(taskLists.id, ids)));
}

/** The tasks and lists behind activity events, with the lists of those tasks. */
export async function recordsForActivity(workspaceId: string, ids: string[]): Promise<Records> {
  const found = await findTasks(
    workspaceId,
    ids.filter((id) => id.startsWith("tk_")),
  );
  const named = ids.filter((id) => id.startsWith("tl_"));
  const listIds = new Set([...named, ...found.map((task) => task.listId)]);
  const lists = await findLists(workspaceId, [...listIds]);
  return { tasks: byId(found), lists: byId(lists) };
}
