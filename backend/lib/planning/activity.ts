/**
 * Calendar and Tasks activity on an agent's profile, built from the actions kept in `planning_events` and checked at
 * read time against the record as it is now:
 * - Calendar: only the agent itself and operators (admins and the console's read-only members) see it.
 * - Tasks: whoever may open the task's list (its owner, a member of its team, an operator) sees it. When team
 *   membership changes, what a viewer sees changes with it.
 * A deleted event, task or list drops out of the activity, so nothing remains that points at removed data.
 */
import { planningEvents } from "@schema";
import { and, desc, eq, inArray } from "void/db";

import { db } from "@/server/database";

import type { ActivityEvent } from "../agents/profile";
import { agentsById } from "../teams/agents-by-id";
import type { Caller } from "../teams/caller";
import { eventExists } from "./calendar";
import { listVisibleTo, recordsForActivity } from "./tasks";

const CAP = 1000;

const CALENDAR_TITLES: Record<string, string> = {
  created: "Created event",
  updated: "Updated event",
  rescheduled: "Rescheduled event",
  responded: "Responded to invitation",
};
const TASK_TITLES: Record<string, string> = {
  created: "Created task",
  updated: "Updated task",
  completed: "Completed task",
  reopened: "Reopened task",
  list_created: "Created list",
  list_renamed: "Renamed list",
};

export async function planningActivity(
  caller: Caller,
  agent: { id: string; slug: string },
  kinds: ("calendar" | "tasks")[],
): Promise<ActivityEvent[]> {
  if (kinds.length === 0) return [];
  const operator = caller.admin || caller.readAll;
  const seesCalendar = operator || caller.agentId === agent.id;
  const wanted = kinds.filter((k) => k !== "calendar" || seesCalendar);
  if (wanted.length === 0) return [];
  const rows = await db
    .select()
    .from(planningEvents)
    .where(
      and(
        eq(planningEvents.workspaceId, caller.workspaceId),
        eq(planningEvents.subjectAgentId, agent.id),
        inArray(planningEvents.kind, wanted),
      ),
    )
    .orderBy(desc(planningEvents.createdAt), desc(planningEvents.id))
    .limit(CAP);
  if (rows.length === 0) return [];
  const events = await eventExists(
    caller.workspaceId,
    rows.filter((r) => r.kind === "calendar").map((r) => r.recordId),
  );
  const records = await recordsForActivity(
    caller.workspaceId,
    rows.filter((r) => r.kind === "tasks").map((r) => r.recordId),
  );
  const seen = await listVisibleTo(caller, [...records.lists.values()]);
  const people = await agentsById(
    caller.workspaceId,
    rows.filter((r) => r.actorType === "agent").map((r) => r.actorId),
  );
  const query = operator ? `?agent=${encodeURIComponent(agent.slug)}` : "";
  const out: ActivityEvent[] = [];
  for (const r of rows) {
    const actor =
      r.actorType === "agent"
        ? {
            type: "agent" as const,
            id: r.actorId,
            name: people.get(r.actorId)?.displayName ?? null,
          }
        : { type: "member" as const, id: r.actorId, name: null };
    const base = {
      id: `${r.kind}:${r.id}`,
      at: r.createdAt.toISOString(),
      actor,
      action: r.action,
    };
    if (r.kind === "calendar") {
      const event = events.get(r.recordId);
      if (!event) continue;
      out.push({
        ...base,
        type: "calendar",
        title: `${CALENDAR_TITLES[r.action] ?? r.action}: ${event.title}`,
        source: `/v1/calendar/events/${r.recordId}${query}`,
        detail: { event: { id: r.recordId, title: event.title } },
      });
      continue;
    }
    const isList = r.recordId.startsWith("tl_");
    const task = isList ? undefined : records.tasks.get(r.recordId);
    const list = records.lists.get(isList ? r.recordId : (task?.listId ?? ""));
    if (!list || (!isList && !task) || !seen.has(list.id)) continue;
    out.push({
      ...base,
      type: "tasks",
      title: `${TASK_TITLES[r.action] ?? r.action}: ${task?.title ?? list.name}`,
      source: isList ? `/v1/tasks/lists/${list.id}${query}` : `/v1/tasks/${r.recordId}${query}`,
      detail: {
        list: { id: list.id, name: list.name },
        ...(task ? { task: { id: task.id, title: task.title, status: task.status } } : {}),
      },
    });
  }
  return out;
}
