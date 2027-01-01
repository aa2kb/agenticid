/**
 * Database activity on an agent's profile (All activity), built from `database_events` and checked at read time: an
 * event shows only to a viewer who has a role on that database now, so losing access hides it and gaining access shows
 * it. There is no admin override: a person in the console sees this activity only as an agent that has access. The
 * full, immutable history of a row stays in its own D1 timeline.
 */
import { databaseEvents, databases } from "@schema";
import { and, desc, eq } from "void/db";

import { db } from "@/server/database";

import type { ActivityEvent } from "../agents/profile";
import type { Caller } from "../teams/caller";
import { agentsById } from "../teams/model";
import { rolesFor } from "./access";

const CAP = 1000;

const TITLES: Record<string, string> = {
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

export async function databaseActivity(
  caller: Caller,
  agent: { id: string },
): Promise<ActivityEvent[]> {
  if (!caller.agentId) return [];
  const who = { workspaceId: caller.workspaceId, agentId: caller.agentId };
  const rows = await db
    .select()
    .from(databaseEvents)
    .where(
      and(
        eq(databaseEvents.workspaceId, caller.workspaceId),
        eq(databaseEvents.actorType, "agent"),
        eq(databaseEvents.actorId, agent.id),
      ),
    )
    .orderBy(desc(databaseEvents.createdAt), desc(databaseEvents.id))
    .limit(CAP);
  if (rows.length === 0) return [];
  const ids = [...new Set(rows.map((r) => r.databaseId))];
  const found = await db
    .select()
    .from(databases)
    .where(eq(databases.workspaceId, caller.workspaceId));
  const mine = found.filter((d) => ids.includes(d.id));
  const roles = await rolesFor(who, mine);
  const byId = new Map(mine.map((d) => [d.id, d]));
  const people = await agentsById(caller.workspaceId, [agent.id]);
  const actor = {
    type: "agent" as const,
    id: agent.id,
    name: people.get(agent.id)?.displayName ?? null,
  };
  const out: ActivityEvent[] = [];
  for (const r of rows) {
    const database = byId.get(r.databaseId);
    if (!database || !roles.has(database.id)) continue;
    const base = `/v1/databases/${database.id}`;
    const source =
      database.status === "archived"
        ? null
        : r.recordId && r.tableKey
          ? `${base}/tables/${r.tableKey}/rows/${r.recordId}`
          : r.tableKey && !r.action.startsWith("table.archived")
            ? `${base}/tables/${r.tableKey}`
            : base;
    out.push({
      id: `database:${r.id}`,
      type: "database",
      at: r.createdAt.toISOString(),
      actor,
      action: r.action,
      title: `${TITLES[r.action] ?? r.action}: ${database.name}`,
      source,
      detail: {
        database: { id: database.id, name: database.name },
        ...(r.tableKey ? { table: r.tableKey } : {}),
        ...(r.recordId ? { rowId: r.recordId } : {}),
        ...(r.detail ? { detail: r.detail } : {}),
      },
    });
  }
  return out;
}
