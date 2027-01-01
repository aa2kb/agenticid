import { agents, agentTeamMembers, agentTeams, taskLists, tasks } from "@schema";
import { and, asc, eq, inArray, isNull, or } from "void/db";

import { isDay } from "@/lib/planning/time";
import { db } from "@/server/database";

import { ApiProblem, notFound } from "../api/problem";
import { newId } from "../ids";
import type { Caller } from "../teams/caller";
import { agentsById, ensureAllAgents, page, runBatch } from "../teams/model";
/**
 * Task lists and tasks. A list is personal (only its owner agent, and operators) or shared with one team (every active
 * member of it). Access is worked out when asked, never copied: a member who is added gains the list, a member who is
 * removed (or a team that is archived) loses it, and that includes the list's tasks, activity and calendar deadlines.
 * Assignees: a personal list assigns to its owner or nobody; a shared list to an active member of its team or nobody.
 */
import { owners } from "../workspace/sharing";
import { resolveSubject } from "./access";
import type { Subject } from "./access";
import { recordPlanning } from "./record";

export const STATUSES = ["todo", "in_progress", "done"] as const;
export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type Status = (typeof STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];
export const LIST_NAME_MAX = 80;
export const TASK_TITLE_MAX = 200;
export const TASK_NOTES_MAX = 4000;
const RANK: Record<Priority, number> = { urgent: 3, high: 2, normal: 1, low: 0 };

type ListRow = typeof taskLists.$inferSelect;
type TaskRow = typeof tasks.$inferSelect;
type TeamRole = "owner" | "manager" | "member";

const bad = (field: string, message: string): ApiProblem =>
  new ApiProblem(400, "invalid_request", `${field}: ${message}`);

/** The teams an agent may share lists with right now: active teams it belongs to, and All Agents (while the agent is active). */
async function teamsOf(
  workspaceId: string,
  agentId: string,
): Promise<
  Map<string, { id: string; name: string; kind: "custom" | "all_agents"; role: TeamRole | null }>
> {
  await ensureAllAgents(workspaceId);
  const [rows, [me]] = await Promise.all([
    db
      .select({
        id: agentTeams.id,
        name: agentTeams.name,
        kind: agentTeams.kind,
        role: agentTeamMembers.role,
      })
      .from(agentTeams)
      .leftJoin(
        agentTeamMembers,
        and(eq(agentTeamMembers.teamId, agentTeams.id), eq(agentTeamMembers.agentId, agentId)),
      )
      .where(and(eq(agentTeams.workspaceId, workspaceId), eq(agentTeams.status, "active"))),
    db
      .select({ status: agents.status })
      .from(agents)
      .where(and(eq(agents.workspaceId, workspaceId), eq(agents.id, agentId)))
      .limit(1),
  ]);
  const out = new Map<
    string,
    { id: string; name: string; kind: "custom" | "all_agents"; role: TeamRole | null }
  >();
  for (const r of rows) {
    if (r.kind === "all_agents" ? me?.status === "active" : r.role !== null) {
      out.set(r.id, {
        id: r.id,
        name: r.name,
        kind: r.kind,
        role: r.kind === "all_agents" ? null : r.role,
      });
    }
  }
  return out;
}

/** Lists the subject may open: its personal lists and the lists of its teams. */
async function listsOf(
  workspaceId: string,
  subject: Subject,
): Promise<{ rows: ListRow[]; teams: Awaited<ReturnType<typeof teamsOf>> }> {
  const teams = await teamsOf(workspaceId, subject.id);
  const ids = [...teams.keys()];
  const rows = await db
    .select()
    .from(taskLists)
    .where(
      and(
        eq(taskLists.workspaceId, workspaceId),
        or(
          and(isNull(taskLists.teamId), eq(taskLists.ownerAgentId, subject.id)),
          ids.length > 0 ? inArray(taskLists.teamId, ids) : undefined,
        ),
      ),
    )
    .orderBy(asc(taskLists.nameKey));
  return { rows, teams };
}

async function openList(workspaceId: string, subject: Subject, id: string) {
  const [row] = await db
    .select()
    .from(taskLists)
    .where(and(eq(taskLists.workspaceId, workspaceId), eq(taskLists.id, id)))
    .limit(1);
  if (!row) throw notFound();
  const teams = await teamsOf(workspaceId, subject.id);
  if (row.teamId ? !teams.has(row.teamId) : row.ownerAgentId !== subject.id) throw notFound();
  return { row, teams };
}

/** Whether a caller (agent or operator) may see a list: its owner, a member of its team, or an operator. Used by activity. */
export async function listVisibleTo(caller: Caller, lists: ListRow[]): Promise<Set<string>> {
  if (caller.admin || caller.readAll) return new Set(lists.map((l) => l.id));
  if (!caller.agentId) return new Set();
  const teams = await teamsOf(caller.workspaceId, caller.agentId);
  return new Set(
    lists
      .filter((l) => (l.teamId ? teams.has(l.teamId) : l.ownerAgentId === caller.agentId))
      .map((l) => l.id),
  );
}

function present(
  people: Awaited<ReturnType<typeof owners>>,
  subject: Subject,
  rows: ListRow[],
  teams: Awaited<ReturnType<typeof teamsOf>>,
  counts: Map<string, { open: number; total: number }>,
) {
  return rows.map((r) => {
    const team = r.teamId ? teams.get(r.teamId) : undefined;
    const lead = r.teamId
      ? r.ownerAgentId === subject.id || team?.role === "owner" || team?.role === "manager"
      : r.ownerAgentId === subject.id;
    return {
      id: r.id,
      owner: people.get(r.ownerAgentId)!,
      name: r.name,
      access: r.teamId ? ("shared" as const) : ("personal" as const),
      team: team ? { id: team.id, name: team.name, default: team.kind === "all_agents" } : null,
      openCount: counts.get(r.id)?.open ?? 0,
      taskCount: counts.get(r.id)?.total ?? 0,
      can: {
        addTasks: subject.write,
        rename: subject.write && lead,
        delete: subject.write && lead,
      },
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  });
}
export type TaskList = ReturnType<typeof present>[number];

async function countsFor(workspaceId: string, listIds: string[]) {
  const counts = new Map<string, { open: number; total: number }>();
  if (listIds.length === 0) return counts;
  const rows = await db
    .select({ listId: tasks.listId, status: tasks.status })
    .from(tasks)
    .where(and(eq(tasks.workspaceId, workspaceId), inArray(tasks.listId, listIds)));
  for (const r of rows) {
    const c = counts.get(r.listId) ?? { open: 0, total: 0 };
    c.total += 1;
    if (r.status !== "done") c.open += 1;
    counts.set(r.listId, c);
  }
  return counts;
}

export async function listLists(caller: Caller, query: { agent?: string | undefined }) {
  const subject = await resolveSubject(caller, query.agent, "read");
  const { rows, teams } = await listsOf(caller.workspaceId, subject);
  const [people, counts] = await Promise.all([
    owners(
      caller.workspaceId,
      rows.map((r) => r.ownerAgentId),
    ),
    countsFor(
      caller.workspaceId,
      rows.map((r) => r.id),
    ),
  ]);
  return {
    agent: { id: subject.id, slug: subject.slug, name: subject.name },
    lists: present(people, subject, rows, teams, counts),
  };
}

/** The teams the agent may share a new list with. */
export async function listShareTargets(caller: Caller, query: { agent?: string | undefined }) {
  const subject = await resolveSubject(caller, query.agent, "read");
  const teams = [...(await teamsOf(caller.workspaceId, subject.id)).values()].sort((a, b) =>
    a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "all_agents" ? -1 : 1,
  );
  return {
    teams: teams.map((t) => ({ id: t.id, name: t.name, default: t.kind === "all_agents" })),
  };
}

export async function getList(caller: Caller, id: string, agent?: string) {
  const subject = await resolveSubject(caller, agent, "read");
  const { row, teams } = await openList(caller.workspaceId, subject, id);
  const [people, counts] = await Promise.all([
    owners(caller.workspaceId, [row.ownerAgentId]),
    countsFor(caller.workspaceId, [id]),
  ]);
  return present(people, subject, [row], teams, counts)[0]!;
}

function cleanListName(raw: string): { name: string; key: string } {
  const name = raw.trim().replaceAll(/\s+/g, " ");
  if (!name) throw bad("name", "Enter a list name");
  if (name.length > LIST_NAME_MAX) throw bad("name", `At most ${LIST_NAME_MAX} characters`);
  if (/\p{Cc}/u.test(name)) throw bad("name", "No control characters");
  return { name, key: name.toLowerCase() };
}

const exists = () => new ApiProblem(409, "list_exists", "A list with this name already exists");

async function nameTaken(
  workspaceId: string,
  subject: Subject,
  teamId: string | null,
  key: string,
  except?: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: taskLists.id })
    .from(taskLists)
    .where(
      and(
        eq(taskLists.workspaceId, workspaceId),
        eq(taskLists.nameKey, key),
        teamId
          ? eq(taskLists.teamId, teamId)
          : and(isNull(taskLists.teamId), eq(taskLists.ownerAgentId, subject.id)),
      ),
    );
  return rows.some((r) => r.id !== except);
}

/** `team` empty makes a personal list; a team id shares it with that team (you must belong to it). */
export async function createList(
  caller: Caller,
  input: { name: string; team?: string | null | undefined },
  agent?: string,
) {
  const subject = await resolveSubject(caller, agent, "write");
  const { name, key } = cleanListName(input.name);
  const teams = await teamsOf(caller.workspaceId, subject.id);
  if (input.team && !teams.has(input.team)) {
    throw new ApiProblem(
      403,
      "forbidden",
      "Share a list only with an active team the agent belongs to",
    );
  }
  const teamId = input.team || null;
  if (await nameTaken(caller.workspaceId, subject, teamId, key)) throw exists();
  const id = newId("tl");
  const at = new Date();
  try {
    await runBatch([
      db.insert(taskLists).values({
        id,
        workspaceId: caller.workspaceId,
        name,
        nameKey: key,
        ownerAgentId: subject.id,
        teamId,
        createdAt: at,
        updatedAt: at,
      }),
      ...recordPlanning(caller, {
        kind: "tasks",
        action: "list_created",
        subjectAgentId: subject.id,
        recordId: id,
        target: "task_list",
        at,
      }),
    ]);
  } catch (error) {
    if (/UNIQUE/i.test(String(error))) throw exists();
    throw error;
  }
  return getList(caller, id, subject.id);
}

async function leadOf(subject: Subject, row: ListRow, teams: Awaited<ReturnType<typeof teamsOf>>) {
  const team = row.teamId ? teams.get(row.teamId) : undefined;
  const lead = row.teamId
    ? row.ownerAgentId === subject.id || team?.role === "owner" || team?.role === "manager"
    : row.ownerAgentId === subject.id;
  if (!lead) {
    throw new ApiProblem(
      403,
      "forbidden",
      row.teamId
        ? "Only the list's creator or the team's owner or managers can do this"
        : "Only the list's owner can do this",
    );
  }
}

export async function renameList(
  caller: Caller,
  id: string,
  input: { name: string },
  agent?: string,
) {
  const subject = await resolveSubject(caller, agent, "write");
  const { row, teams } = await openList(caller.workspaceId, subject, id);
  await leadOf(subject, row, teams);
  const { name, key } = cleanListName(input.name);
  if (await nameTaken(caller.workspaceId, subject, row.teamId, key, id)) throw exists();
  const at = new Date();
  try {
    await runBatch([
      db
        .update(taskLists)
        .set({ name, nameKey: key, updatedAt: at })
        .where(and(eq(taskLists.workspaceId, caller.workspaceId), eq(taskLists.id, id))),
      ...recordPlanning(caller, {
        kind: "tasks",
        action: "list_renamed",
        subjectAgentId: subject.id,
        recordId: id,
        target: "task_list",
        at,
      }),
    ]);
  } catch (error) {
    if (/UNIQUE/i.test(String(error))) throw exists();
    throw error;
  }
  return getList(caller, id, subject.id);
}

/** Deleting a list deletes the tasks in it. */
export async function deleteList(caller: Caller, id: string, agent?: string) {
  const subject = await resolveSubject(caller, agent, "write");
  const { row, teams } = await openList(caller.workspaceId, subject, id);
  await leadOf(subject, row, teams);
  const removed = (await countsFor(caller.workspaceId, [id])).get(id)?.total ?? 0;
  const at = new Date();
  await runBatch([
    db.delete(tasks).where(and(eq(tasks.workspaceId, caller.workspaceId), eq(tasks.listId, id))),
    db
      .delete(taskLists)
      .where(and(eq(taskLists.workspaceId, caller.workspaceId), eq(taskLists.id, id))),
    ...recordPlanning(caller, {
      kind: "tasks",
      action: "list_deleted",
      subjectAgentId: subject.id,
      recordId: id,
      target: "task_list",
      at,
    }),
  ]);
  return { id, tasksRemoved: removed };
}

async function presentTasks(
  workspaceId: string,
  rows: TaskRow[],
  lists: Map<string, ListRow>,
  teams: Awaited<ReturnType<typeof teamsOf>>,
) {
  const people = await agentsById(
    workspaceId,
    rows.flatMap((r) => [r.assigneeAgentId ?? "", r.createdByAgentId]),
  );
  const ref = (id: string | null): { id: string; slug: string; name: string } | null => {
    const a = id ? people.get(id) : undefined;
    return a ? { id: a.id, slug: a.slug, name: a.displayName } : null;
  };
  return rows.map((r) => {
    const list = lists.get(r.listId)!;
    return {
      id: r.id,
      list: {
        id: list.id,
        name: list.name,
        access: list.teamId ? ("shared" as const) : ("personal" as const),
        team: list.teamId ? { id: list.teamId, name: teams.get(list.teamId)?.name ?? "" } : null,
      },
      title: r.title,
      notes: r.notes,
      assignee: ref(r.assigneeAgentId),
      dueDate: r.dueDate,
      status: r.status,
      priority: r.priority,
      done: r.status === "done",
      createdBy: ref(r.createdByAgentId),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    };
  });
}
export type Task = Awaited<ReturnType<typeof presentTasks>>[number];

export type TaskQuery = {
  agent?: string | undefined;
  list?: string | undefined;
  state?: "open" | "done" | "all" | undefined;
  status?: Status | undefined;
  q?: string | undefined;
  assignee?: string | undefined;
  priority?: Priority | undefined;
  dueFrom?: string | undefined;
  dueTo?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};

export async function listTasks(caller: Caller, query: TaskQuery) {
  const subject = await resolveSubject(caller, query.agent, "read");
  const { rows: lists, teams } = await listsOf(caller.workspaceId, subject);
  if (query.list && !lists.some((l) => l.id === query.list)) throw notFound();
  for (const [field, value] of [
    ["dueFrom", query.dueFrom],
    ["dueTo", query.dueTo],
  ] as const) {
    if (value && !isDay(value)) throw bad(field, "Use a day, such as 2026-12-14");
  }
  let assigneeId: string | null | undefined;
  if (query.assignee) {
    if (query.assignee === "none") assigneeId = null;
    else {
      const [a] = await db
        .select({ id: agents.id })
        .from(agents)
        .where(
          and(
            eq(agents.workspaceId, caller.workspaceId),
            or(eq(agents.id, query.assignee), eq(agents.slug, query.assignee)),
          ),
        )
        .limit(1);
      assigneeId = a?.id ?? "";
    }
  }
  const scope = query.list ? lists.filter((l) => l.id === query.list) : lists;
  if (scope.length === 0) {
    return {
      agent: { id: subject.id, slug: subject.slug, name: subject.name },
      tasks: [],
      next: null,
      total: 0,
    };
  }
  const rows = await db
    .select()
    .from(tasks)
    .where(
      and(
        eq(tasks.workspaceId, caller.workspaceId),
        inArray(
          tasks.listId,
          scope.map((l) => l.id),
        ),
      ),
    );
  const needle = query.q?.trim().toLowerCase();
  const kept = rows.filter((t) => {
    if (query.state === "open" && t.status === "done") return false;
    if (query.state === "done" && t.status !== "done") return false;
    if (query.status && t.status !== query.status) return false;
    if (query.priority && t.priority !== query.priority) return false;
    if (assigneeId !== undefined && t.assigneeAgentId !== assigneeId) return false;
    if (query.dueFrom && (!t.dueDate || t.dueDate < query.dueFrom)) return false;
    if (query.dueTo && (!t.dueDate || t.dueDate > query.dueTo)) return false;
    if (needle && !`${t.title}\n${t.notes}`.toLowerCase().includes(needle)) return false;
    return true;
  });
  kept.sort(
    (a, b) =>
      Number(a.status === "done") - Number(b.status === "done") ||
      (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
      RANK[b.priority] - RANK[a.priority] ||
      a.createdAt.getTime() - b.createdAt.getTime() ||
      a.id.localeCompare(b.id),
  );
  const { items, next } = page(kept, query.cursor, query.limit, 100);
  return {
    agent: { id: subject.id, slug: subject.slug, name: subject.name },
    tasks: await presentTasks(
      caller.workspaceId,
      items,
      new Map(lists.map((l) => [l.id, l])),
      teams,
    ),
    next,
    total: kept.length,
  };
}

async function openTask(workspaceId: string, subject: Subject, id: string) {
  const [row] = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.workspaceId, workspaceId), eq(tasks.id, id)))
    .limit(1);
  if (!row) throw notFound();
  const { row: list, teams } = await openList(workspaceId, subject, row.listId);
  return { row, list, teams };
}

async function oneTask(workspaceId: string, subject: Subject, id: string) {
  const { row, list, teams } = await openTask(workspaceId, subject, id);
  return (await presentTasks(workspaceId, [row], new Map([[list.id, list]]), teams))[0]!;
}

export async function getTask(caller: Caller, id: string, agent?: string) {
  return oneTask(caller.workspaceId, await resolveSubject(caller, agent, "read"), id);
}

/** An assignee for a list: null (Unassigned), the owner of a personal list, or an active member of the shared list's team. */
async function assigneeFor(
  workspaceId: string,
  list: ListRow,
  ref: string | null,
): Promise<string | null> {
  if (ref === null || ref === "") return null;
  const [a] = await db
    .select({ id: agents.id, status: agents.status })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), or(eq(agents.id, ref), eq(agents.slug, ref))))
    .limit(1);
  const refuse = (): ApiProblem =>
    new ApiProblem(
      422,
      "invalid_assignee",
      list.teamId
        ? "Assign a shared task to an active member of the list's team, or leave it unassigned"
        : "A personal task can only be assigned to its owner or left unassigned",
    );
  if (!a || a.status !== "active") throw refuse();
  if (!list.teamId) {
    if (a.id !== list.ownerAgentId) throw refuse();
    return a.id;
  }
  const team = (await teamsOf(workspaceId, a.id)).get(list.teamId);
  if (!team) throw refuse();
  return a.id;
}

function cleanTitle(raw: string): string {
  const title = raw.trim().replaceAll(/\s+/g, " ");
  if (!title) throw bad("title", "Enter a task title");
  if (title.length > TASK_TITLE_MAX) throw bad("title", `At most ${TASK_TITLE_MAX} characters`);
  if (/\p{Cc}/u.test(title)) throw bad("title", "No control characters");
  return title;
}

function cleanNotes(raw: string): string {
  const notes = raw.trim();
  if (notes.length > TASK_NOTES_MAX) throw bad("notes", `At most ${TASK_NOTES_MAX} characters`);
  return notes;
}

function cleanDue(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (!isDay(value)) throw bad("dueDate", "Use a day, such as 2026-12-14");
  return value;
}

export type TaskInput = {
  list: string;
  title: string;
  notes?: string;
  assignee?: string | null;
  dueDate?: string | null;
  status?: Status;
  priority?: Priority;
};
export type TaskPatch = Partial<Omit<TaskInput, "list">>;

export async function createTask(caller: Caller, input: TaskInput, agent?: string) {
  const subject = await resolveSubject(caller, agent, "write");
  const { row: list } = await openList(caller.workspaceId, subject, input.list);
  const id = newId("tk");
  const at = new Date();
  const status = input.status ?? "todo";
  const title = cleanTitle(input.title);
  const assignee = await assigneeFor(caller.workspaceId, list, input.assignee ?? null);
  await runBatch([
    db.insert(tasks).values({
      id,
      workspaceId: caller.workspaceId,
      listId: list.id,
      title,
      notes: cleanNotes(input.notes ?? ""),
      assigneeAgentId: assignee,
      dueDate: cleanDue(input.dueDate),
      status,
      priority: input.priority ?? "normal",
      createdByAgentId: subject.id,
      createdAt: at,
      updatedAt: at,
      completedAt: status === "done" ? at : null,
    }),
    ...recordPlanning(caller, {
      kind: "tasks",
      action: "created",
      subjectAgentId: subject.id,
      recordId: id,
      target: "task",
      at,
    }),
  ]);
  return oneTask(caller.workspaceId, subject, id);
}

export async function updateTask(caller: Caller, id: string, patch: TaskPatch, agent?: string) {
  const subject = await resolveSubject(caller, agent, "write");
  const { row, list } = await openTask(caller.workspaceId, subject, id);
  const at = new Date();
  const status = patch.status ?? row.status;
  const assignee =
    patch.assignee === undefined
      ? row.assigneeAgentId
      : await assigneeFor(caller.workspaceId, list, patch.assignee);
  const action =
    status === row.status
      ? "updated"
      : status === "done"
        ? "completed"
        : row.status === "done"
          ? "reopened"
          : "updated";
  await runBatch([
    db
      .update(tasks)
      .set({
        title: patch.title === undefined ? row.title : cleanTitle(patch.title),
        notes: patch.notes === undefined ? row.notes : cleanNotes(patch.notes),
        assigneeAgentId: assignee,
        dueDate: patch.dueDate === undefined ? row.dueDate : cleanDue(patch.dueDate),
        status,
        priority: patch.priority ?? row.priority,
        completedAt: status === "done" ? (row.status === "done" ? row.completedAt : at) : null,
        updatedAt: at,
      })
      .where(and(eq(tasks.workspaceId, caller.workspaceId), eq(tasks.id, id))),
    ...recordPlanning(caller, {
      kind: "tasks",
      action,
      subjectAgentId: subject.id,
      recordId: id,
      target: "task",
      at,
    }),
  ]);
  return oneTask(caller.workspaceId, subject, id);
}

export async function deleteTask(caller: Caller, id: string, agent?: string) {
  const subject = await resolveSubject(caller, agent, "write");
  await openTask(caller.workspaceId, subject, id);
  const at = new Date();
  await runBatch([
    db.delete(tasks).where(and(eq(tasks.workspaceId, caller.workspaceId), eq(tasks.id, id))),
    ...recordPlanning(caller, {
      kind: "tasks",
      action: "deleted",
      subjectAgentId: subject.id,
      recordId: id,
      target: "task",
      at,
    }),
  ]);
  return { id };
}

/** Open tasks assigned to the agent that have a due date in the range, from the lists it may open: the calendar's task-deadline overlay. */
export async function listDeadlines(
  caller: Caller,
  query: { agent?: string | undefined; from?: string | undefined; to?: string | undefined },
) {
  const subject = await resolveSubject(caller, query.agent, "read");
  for (const [field, value] of [
    ["from", query.from],
    ["to", query.to],
  ] as const) {
    if (value && !isDay(value)) throw bad(field, "Use a day, such as 2026-12-14");
  }
  const { rows: lists } = await listsOf(caller.workspaceId, subject);
  if (lists.length === 0) {
    return { agent: { id: subject.id, slug: subject.slug, name: subject.name }, deadlines: [] };
  }
  const rows = await db
    .select()
    .from(tasks)
    .where(
      and(
        eq(tasks.workspaceId, caller.workspaceId),
        eq(tasks.assigneeAgentId, subject.id),
        inArray(
          tasks.listId,
          lists.map((l) => l.id),
        ),
      ),
    );
  const byList = new Map(lists.map((l) => [l.id, l]));
  const deadlines = rows
    .filter(
      (t) =>
        t.status !== "done" &&
        t.dueDate &&
        (!query.from || t.dueDate >= query.from) &&
        (!query.to || t.dueDate <= query.to),
    )
    .sort(
      (a, b) =>
        a.dueDate!.localeCompare(b.dueDate!) ||
        RANK[b.priority] - RANK[a.priority] ||
        a.id.localeCompare(b.id),
    )
    .map((t) => ({
      taskId: t.id,
      title: t.title,
      date: t.dueDate!,
      status: t.status,
      priority: t.priority,
      list: { id: t.listId, name: byList.get(t.listId)!.name },
    }));
  return { agent: { id: subject.id, slug: subject.slug, name: subject.name }, deadlines };
}

/** Task and list rows behind activity events, for the activity reader. */
export async function recordsForActivity(workspaceId: string, ids: string[]) {
  const taskIds = ids.filter((i) => i.startsWith("tk_"));
  const listIds = ids.filter((i) => i.startsWith("tl_"));
  const [taskRows, listRows] = await Promise.all([
    taskIds.length > 0
      ? db
          .select()
          .from(tasks)
          .where(and(eq(tasks.workspaceId, workspaceId), inArray(tasks.id, taskIds)))
      : ([] as TaskRow[]),
    listIds.length > 0
      ? db
          .select()
          .from(taskLists)
          .where(and(eq(taskLists.workspaceId, workspaceId), inArray(taskLists.id, listIds)))
      : ([] as ListRow[]),
  ]);
  const parentIds = [...new Set(taskRows.map((t) => t.listId).filter((l) => !listIds.includes(l)))];
  const parents =
    parentIds.length > 0
      ? await db
          .select()
          .from(taskLists)
          .where(and(eq(taskLists.workspaceId, workspaceId), inArray(taskLists.id, parentIds)))
      : [];
  const lists = new Map([...listRows, ...parents].map((l) => [l.id, l]));
  return { tasks: new Map(taskRows.map((t) => [t.id, t])), lists };
}
