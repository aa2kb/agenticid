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

import type { ActivityEvent } from "../agents/activity/activity-event";
import { agentsById } from "../teams/agents-by-id";
import type { Caller } from "../teams/caller";
import type { PlanningRow } from "./activity/activity-entry";
import { calendarEntries } from "./activity/calendar-entries";
import { taskEntries } from "./activity/task-entries";

const MAX_ACTIONS = 1000;

type Kind = PlanningRow["kind"];

async function latestActions(
  workspaceId: string,
  subjectAgentId: string,
  kinds: Kind[],
): Promise<PlanningRow[]> {
  if (kinds.length === 0) return [];
  return db
    .select()
    .from(planningEvents)
    .where(
      and(
        eq(planningEvents.workspaceId, workspaceId),
        eq(planningEvents.subjectAgentId, subjectAgentId),
        inArray(planningEvents.kind, kinds),
      ),
    )
    .orderBy(desc(planningEvents.createdAt), desc(planningEvents.id))
    .limit(MAX_ACTIONS);
}

async function agentNames(
  workspaceId: string,
  rows: PlanningRow[],
): Promise<ReadonlyMap<string, string>> {
  const agentIds = rows.filter((row) => row.actorType === "agent").map((row) => row.actorId);
  const people = await agentsById(workspaceId, agentIds);
  return new Map([...people.values()].map((person) => [person.id, person.displayName]));
}

/** The calendar and task actions of an agent that the caller may see now, newest first. */
export async function planningActivity(
  caller: Caller,
  agent: { id: string; slug: string },
  kinds: Kind[],
): Promise<ActivityEvent[]> {
  const { workspaceId } = caller;
  const operator = caller.admin || caller.readAll;
  const seesCalendar = operator || caller.agentId === agent.id;
  const visible = kinds.filter((kind) => kind !== "calendar" || seesCalendar);
  const rows = await latestActions(workspaceId, agent.id, visible);
  if (rows.length === 0) return [];
  const events = await calendarEntries(workspaceId, rows);
  const entries = new Map([...events, ...(await taskEntries(caller, rows))]);
  const names = await agentNames(workspaceId, rows);
  const query = operator ? `?agent=${encodeURIComponent(agent.slug)}` : "";
  return rows.flatMap(({ id, kind, createdAt, actorType, actorId, action }) => {
    const entry = entries.get(id);
    if (!entry) return [];
    const name = names.get(actorId) ?? null;
    return {
      id: `${kind}:${id}`,
      at: createdAt.toISOString(),
      actor: { type: actorType, id: actorId, name },
      action,
      type: entry.type,
      title: entry.title,
      source: `${entry.source}${query}`,
      detail: entry.detail,
    };
  });
}
