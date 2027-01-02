/**
 * Database activity on an agent's profile (All activity), built from `database_events` and checked at read time: an
 * event shows only to a viewer who has a role on that database now, so losing access hides it and gaining access shows
 * it. There is no admin override: a person in the console sees this activity only as an agent that has access. The
 * full, immutable history of a row stays in its own D1 timeline.
 */
import { databaseEvents, databases } from "@schema";
import { and, desc, eq } from "void/db";

import { db } from "@/server/database";

import type { ActivityEvent } from "../agents/activity/activity-event";
import { agentsById } from "../teams/agents-by-id";
import type { Caller } from "../teams/caller";
import type { DatabaseRow } from "./access";
import { rolesFor } from "./roles-for";

type EventRow = typeof databaseEvents.$inferSelect;

const CAP = 1000;

const TITLES: Readonly<Record<string, string>> = {
  "database.created": "Created database",
  "database.updated": "Changed database details",
  "database.archived": "Archived database",
  "database.shared": "Shared database",
  "database.access_changed": "Changed database access",
  "database.access_removed": "Removed database access",
  "table.created": "Created table",
  "table.updated": "Changed table",
  "table.archived": "Archived table",
  "field.added": "Added field",
  "field.updated": "Changed field",
  "field.archived": "Archived field",
  "row.created": "Added row",
  "row.updated": "Changed row",
  "row.archived": "Archived row",
  "comment.added": "Commented on a row",
  "comment.edited": "Edited a comment",
  "comment.removed": "Removed a comment",
};

async function findEvents(workspaceId: string, agentId: string): Promise<EventRow[]> {
  return db
    .select()
    .from(databaseEvents)
    .where(
      and(
        eq(databaseEvents.workspaceId, workspaceId),
        eq(databaseEvents.actorType, "agent"),
        eq(databaseEvents.actorId, agentId),
      ),
    )
    .orderBy(desc(databaseEvents.createdAt), desc(databaseEvents.id))
    .limit(CAP);
}

/** The databases of these events that the caller has a role on now, by id. */
async function findVisible(
  who: { workspaceId: string; agentId: string },
  events: readonly EventRow[],
): Promise<Map<string, DatabaseRow>> {
  const ids = new Set(events.map((event) => event.databaseId));
  const found = await db.select().from(databases).where(eq(databases.workspaceId, who.workspaceId));
  const mentioned = found.filter((database) => ids.has(database.id));
  const roles = await rolesFor(who, mentioned);
  return new Map(
    mentioned.flatMap((database) => (roles.has(database.id) ? [[database.id, database]] : [])),
  );
}

/** The API path of what the event changed; none for an archived database. */
function findSource(event: EventRow, database: DatabaseRow): string | null {
  if (database.status === "archived") return null;
  const base = `/v1/databases/${database.id}`;
  if (!event.tableKey) return base;
  const table = `${base}/tables/${event.tableKey}`;
  if (event.recordId) return `${table}/rows/${event.recordId}`;
  return event.action.startsWith("table.archived") ? base : table;
}

function present(
  event: EventRow,
  database: DatabaseRow,
  actor: ActivityEvent["actor"],
): ActivityEvent {
  return {
    id: `database:${event.id}`,
    type: "database",
    at: event.createdAt.toISOString(),
    actor,
    action: event.action,
    title: `${TITLES[event.action] ?? event.action}: ${database.name}`,
    source: findSource(event, database),
    detail: {
      database: { id: database.id, name: database.name },
      ...(event.tableKey ? { table: event.tableKey } : {}),
      ...(event.recordId ? { rowId: event.recordId } : {}),
      ...(event.detail ? { detail: event.detail } : {}),
    },
  };
}

/** What an agent did in databases, newest first, as far as the caller may see it. */
export async function databaseActivity(
  caller: Caller,
  agent: { id: string },
): Promise<ActivityEvent[]> {
  const { agentId, workspaceId } = caller;
  if (!agentId) return [];
  const events = await findEvents(workspaceId, agent.id);
  if (events.length === 0) return [];
  const visible = await findVisible({ workspaceId, agentId }, events);
  const people = await agentsById(workspaceId, [agent.id]);
  const name = people.get(agent.id)?.displayName ?? null;
  return events.flatMap((event) => {
    const database = visible.get(event.databaseId);
    return database ? [present(event, database, { type: "agent", id: agent.id, name })] : [];
  });
}
