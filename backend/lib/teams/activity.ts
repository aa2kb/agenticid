/** A team's activity: who did what and when (creation, settings, invitations, members, roles, transfer, archive, restore). */
import { teamEvents } from "@schema";
import { and, desc, eq, gte, lt } from "void/db";
import type { SQL } from "void/db";

import { jsonObject } from "@/lib/json-object";
import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";
import { agentsById } from "./agents-by-id";
import type { AgentLite } from "./agents-by-id";
import type { Caller } from "./caller";
import { openTeam } from "./open-team";
import { teamError } from "./team-error";

type EventRow = typeof teamEvents.$inferSelect;
type TeamActivity = {
  id: string;
  action: string;
  at: string;
  actor: { type: "agent" | "member" | "system"; id: string; name: string | null };
  subject: { id: string; name: string | null } | null;
  detail: Record<string, unknown>;
};

type ActivityQuery = {
  action?: string | undefined;
  actor?: string | undefined;
  since?: string | undefined;
  until?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};

const PAGE = 25;
const PAGE_MAX = 100;

function timeOf(value: string, name: string): Date {
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) {
    throw new ApiProblemError(
      400,
      "invalid_request",
      `${name}: Use an ISO date, such as 2026-12-01 or 2026-12-01T09:00:00Z`,
    );
  }
  return at;
}

function filtersOf({ action, actor, since, until }: ActivityQuery): SQL[] {
  return [
    ...(action ? [eq(teamEvents.action, action)] : []),
    ...(actor ? [eq(teamEvents.actorId, actor)] : []),
    ...(since ? [gte(teamEvents.createdAt, timeOf(since, "since"))] : []),
    ...(until ? [lt(teamEvents.createdAt, timeOf(until, "until"))] : []),
  ];
}

const cursorAt = (event: EventRow): string => `${event.createdAt.getTime()}_${event.id}`;
const badCursor = (): ApiProblemError =>
  new ApiProblemError(400, "invalid_request", "cursor: Not a cursor from this list");

/** Where the page after the cursor starts; 400 when the cursor names no event of this list. */
function startOf(events: EventRow[], cursor: string | undefined): number {
  if (!cursor) return 0;
  const last = events.findIndex((event) => cursorAt(event) === cursor);
  if (last === -1) throw badCursor();
  return last + 1;
}

function describeEvent(event: EventRow, people: Map<string, AgentLite>): TeamActivity {
  const { id, action, createdAt, actorType, actorId, subjectAgentId, detail } = event;
  const nameOf = (agentId: string): string | null => people.get(agentId)?.displayName ?? null;
  return {
    id,
    action,
    at: createdAt.toISOString(),
    actor: {
      type: actorType,
      id: actorId,
      name: actorType === "agent" ? nameOf(actorId) : null,
    },
    subject: subjectAgentId ? { id: subjectAgentId, name: nameOf(subjectAgentId) } : null,
    detail: jsonObject(detail),
  };
}

/** Newest first. The cursor is `<milliseconds>_<id>` of the last event seen. Owners, managers and admins may read it. */
export async function teamActivity(
  caller: Caller,
  teamId: string,
  query: ActivityQuery,
): Promise<{ events: TeamActivity[]; next: string | null }> {
  const { team, can } = await openTeam(caller, teamId);
  if (!can.viewActivity) {
    throw teamError.forbidden(
      "Only the owner, a manager or a workspace admin can read a team's activity",
    );
  }
  const { workspaceId } = caller;
  const rows = await db
    .select()
    .from(teamEvents)
    .where(
      and(
        eq(teamEvents.workspaceId, workspaceId),
        eq(teamEvents.teamId, team.id),
        ...filtersOf(query),
      ),
    )
    .orderBy(desc(teamEvents.createdAt), desc(teamEvents.id));
  const start = startOf(rows, query.cursor);
  const end = start + Math.min(Math.max(query.limit ?? PAGE, 1), PAGE_MAX);
  const shown = rows.slice(start, end);
  const ids = shown.flatMap(({ actorId, subjectAgentId }) => [actorId, subjectAgentId]);
  const people = await agentsById(workspaceId, ids);
  const last = shown.at(-1);
  return {
    events: shown.map((event) => describeEvent(event, people)),
    next: last && end < rows.length ? cursorAt(last) : null,
  };
}
