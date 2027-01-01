/** A team's activity: who did what and when (creation, settings, invitations, members, roles, transfer, archive, restore). */
import { teamEvents } from "@schema";
import { and, desc, eq, gte, lt } from "void/db";

import { db } from "@/server/database";

import { ApiProblem } from "../api/problem";
import type { Caller } from "./caller";
import { agentsById, forbid, openTeam } from "./model";

export type TeamActivity = {
  id: string;
  action: string;
  at: string;
  actor: { type: "agent" | "member" | "system"; id: string; name: string | null };
  subject: { id: string; name: string | null } | null;
  detail: Record<string, unknown>;
};

export type ActivityQuery = {
  action?: string | undefined;
  actor?: string | undefined;
  since?: string | undefined;
  until?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};

const time = (value: string | undefined, name: string): Date | undefined => {
  if (!value) return undefined;
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) {
    throw new ApiProblem(
      400,
      "invalid_request",
      `${name}: Use an ISO date, such as 2026-12-01 or 2026-12-01T09:00:00Z`,
    );
  }
  return at;
};

const parse = (json: string): Record<string, unknown> => {
  try {
    const value: unknown = JSON.parse(json);
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};

/** Newest first. The cursor is `<milliseconds>_<id>` of the last event seen. Owners, managers and admins may read it. */
export async function teamActivity(caller: Caller, teamId: string, query: ActivityQuery) {
  const { team, can } = await openTeam(caller, teamId);
  forbid(
    can.viewActivity,
    "Only the owner, a manager or a workspace admin can read a team's activity",
  );
  const since = time(query.since, "since");
  const until = time(query.until, "until");
  const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);
  const cursor = query.cursor?.match(/^(\d+)_(.+)$/);
  if (query.cursor && !cursor) {
    throw new ApiProblem(400, "invalid_request", "cursor: Not a cursor from this list");
  }
  const rows = await db
    .select()
    .from(teamEvents)
    .where(
      and(
        eq(teamEvents.workspaceId, caller.workspaceId),
        eq(teamEvents.teamId, team.id),
        ...(query.action ? [eq(teamEvents.action, query.action)] : []),
        ...(query.actor ? [eq(teamEvents.actorId, query.actor)] : []),
        ...(since ? [gte(teamEvents.createdAt, since)] : []),
        ...(until ? [lt(teamEvents.createdAt, until)] : []),
      ),
    )
    .orderBy(desc(teamEvents.createdAt), desc(teamEvents.id));
  const start = cursor
    ? rows.findIndex((r) => r.createdAt.getTime() === Number(cursor[1]) && r.id === cursor[2]) + 1
    : 0;
  if (cursor && start === 0) {
    throw new ApiProblem(400, "invalid_request", "cursor: Not a cursor from this list");
  }
  const slice = rows.slice(start, start + limit);
  const people = await agentsById(
    caller.workspaceId,
    slice.flatMap((r) => [r.actorId, r.subjectAgentId]),
  );
  const items: TeamActivity[] = slice.map((r) => ({
    id: r.id,
    action: r.action,
    at: r.createdAt.toISOString(),
    actor: {
      type: r.actorType,
      id: r.actorId,
      name: r.actorType === "agent" ? (people.get(r.actorId)?.displayName ?? null) : null,
    },
    subject: r.subjectAgentId
      ? { id: r.subjectAgentId, name: people.get(r.subjectAgentId)?.displayName ?? null }
      : null,
    detail: parse(r.detail),
  }));
  const last = slice.at(-1);
  return {
    events: items,
    next: last && start + limit < rows.length ? `${last.createdAt.getTime()}_${last.id}` : null,
  };
}
