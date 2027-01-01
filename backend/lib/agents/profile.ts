/**
 * An agent's profile page as data: who it is, its teams, and its activity (received and sent email, files it created
 * or edited, its repositories, team actions, profile changes). Every event comes from a record the product already keeps; nothing is
 * stored twice. What a viewer sees, and what is counted, follow the same rules:
 *
 * - Email: the agent itself, and workspace admins and the console's members (they can already read every inbox).
 * - Files: private files to the owner and an explicit Admin agent; a Shared Drive's files to agents with a role on it and to
 *   admins and console members (names and times only, never a link they cannot follow).
 * - Team actions: only for teams the viewer can see (a member, All Agents, or an admin).
 * - Calendar: the agent itself and operators. Tasks: whoever may open the task's list (see planning/activity.ts).
 * - Comments: those on items the viewer can open now (see items/activity.ts).
 * - Profile changes: anyone in the workspace who can see the agent.
 */
import {
  apiKeys,
  agents,
  agentTeamMembers,
  agentTeams,
  auditLog,
  searchEvents,
  driveNodes,
  drives,
  messages,
  teamEvents,
} from "@schema";
import { and, desc, eq, inArray, or } from "void/db";

import { AVATAR_COLORS, AVATAR_EYES, AVATAR_SHAPES, randomAvatar } from "@/lib/agent/avatar";
import type { Avatar } from "@/lib/agent/avatar";
import { allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblem, notFound } from "../api/problem";
import { databaseActivity } from "../databases/activity";
import { rolesFor } from "../drive/drives";
import { commentEvents } from "../items/activity";
import { planningActivity } from "../planning/activity";
import { repoProfileActivity } from "../repos/activity";
import type { Caller } from "../teams/caller";
import { ensureAllAgents, page } from "../teams/model";
import { auditEntry } from "./audit-entry";
import { getAgentByRef } from "./read";
import type { ApiAgent } from "./read";

export const ACTIVITY_TYPES = [
  "email",
  "file",
  "team",
  "calendar",
  "tasks",
  "database",
  "repo",
  "comment",
  "search",
  "keys",
  "profile",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export type ActivityEvent = {
  id: string;
  type: ActivityType;
  action: string;
  title: string;
  at: string;
  actor: { type: "agent" | "member" | "system"; id: string; name: string | null } | null;
  /** The API path of the record behind the event, when this viewer may open it. */
  source: string | null;
  detail: Record<string, unknown>;
};

export type ProfileTeam = {
  id: string;
  name: string;
  kind: "custom" | "all_agents";
  role: "owner" | "manager" | "member";
  automatic: boolean;
  status: "active" | "archived";
};

export type Profile = {
  agent: ApiAgent;
  teams: ProfileTeam[];
  counts: {
    all: number;
    email: number;
    files: number;
    teams: number;
    calendar: number;
    tasks: number;
    databases: number;
    repositories: number;
    comments: number;
    searches: number;
    keys: number;
    profile: number;
  };
  can: { editAvatar: boolean; viewEmail: boolean };
};

const SCAN_CAP = 1000;

const isSelf = (caller: Caller, agent: ApiAgent) => caller.agentId === agent.id;
const canViewEmail = (caller: Caller, agent: ApiAgent) =>
  isSelf(caller, agent) ||
  (caller.actorType === "member" ? caller.readAll : caller.keyAdmin === true);
const canEditAvatar = (caller: Caller, agent: ApiAgent) => isSelf(caller, agent) || caller.admin;

async function subjectOf(caller: Caller, ref: string): Promise<ApiAgent> {
  return getAgentByRef(caller, ref);
}

/** Team ids the viewer can see: All Agents and the teams they are in, or every team for admins and console members. */
async function visibleTeamIds(caller: Caller): Promise<Set<string> | "all"> {
  if (caller.admin || caller.readAll) return "all";
  const ids = new Set([allAgentsId(caller.workspaceId)]);
  if (caller.agentId) {
    const mine = await db
      .select({ id: agentTeamMembers.teamId })
      .from(agentTeamMembers)
      .where(
        and(
          eq(agentTeamMembers.workspaceId, caller.workspaceId),
          eq(agentTeamMembers.agentId, caller.agentId),
        ),
      );
    for (const m of mine) ids.add(m.id);
  }
  return ids;
}

export async function getProfile(caller: Caller, ref: string): Promise<Profile> {
  const agent = await subjectOf(caller, ref);
  await ensureAllAgents(caller.workspaceId);
  const visible = await visibleTeamIds(caller);
  const memberships = await db
    .select({
      id: agentTeams.id,
      name: agentTeams.name,
      kind: agentTeams.kind,
      status: agentTeams.status,
      role: agentTeamMembers.role,
    })
    .from(agentTeamMembers)
    .innerJoin(
      agentTeams,
      and(
        eq(agentTeams.workspaceId, agentTeamMembers.workspaceId),
        eq(agentTeams.id, agentTeamMembers.teamId),
      ),
    )
    .where(
      and(
        eq(agentTeamMembers.workspaceId, caller.workspaceId),
        eq(agentTeamMembers.agentId, agent.id),
      ),
    );
  const teams: ProfileTeam[] = memberships.map((m) => ({
    id: m.id,
    name: m.name,
    kind: m.kind,
    role: m.role,
    automatic: false,
    status: m.status,
  }));
  if (agent.status === "active") {
    const [all] = await db
      .select({
        id: agentTeams.id,
        name: agentTeams.name,
        kind: agentTeams.kind,
        status: agentTeams.status,
      })
      .from(agentTeams)
      .where(
        and(
          eq(agentTeams.workspaceId, caller.workspaceId),
          eq(agentTeams.id, allAgentsId(caller.workspaceId)),
        ),
      )
      .limit(1);
    if (all) {
      teams.unshift({
        id: all.id,
        name: all.name,
        kind: all.kind,
        role: "member",
        automatic: true,
        status: all.status,
      });
    }
  }
  const shown = teams.filter((t) => visible === "all" || visible.has(t.id));
  const events = await collect(caller, agent, ACTIVITY_TYPES);
  const counts = {
    all: events.length,
    email: 0,
    files: 0,
    teams: 0,
    calendar: 0,
    tasks: 0,
    databases: 0,
    repositories: 0,
    comments: 0,
    searches: 0,
    keys: 0,
    profile: 0,
  };
  for (const e of events) {
    counts[
      e.type === "file"
        ? "files"
        : e.type === "team"
          ? "teams"
          : e.type === "database"
            ? "databases"
            : e.type === "repo"
              ? "repositories"
              : e.type === "comment"
                ? "comments"
                : e.type === "search"
                  ? "searches"
                  : e.type
    ] += 1;
  }
  return {
    agent: caller.admin
      ? agent
      : (({ manager: _m, canCreateTeams: _c, ...rest }) => rest as ApiAgent)(agent),
    teams: shown,
    counts,
    can: { editAvatar: canEditAvatar(caller, agent), viewEmail: canViewEmail(caller, agent) },
  };
}

type Person = Map<string, string>;

async function names(workspaceId: string, ids: string[]): Promise<Person> {
  const wanted = [...new Set(ids.filter(Boolean))];
  if (wanted.length === 0) return new Map();
  const rows = await db
    .select({ id: agents.id, name: agents.displayName })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), inArray(agents.id, wanted)));
  return new Map(rows.map((r) => [r.id, r.name]));
}

const actorOf = (people: Person, type: string, id: string): ActivityEvent["actor"] => {
  if (type === "agent") return { type: "agent", id, name: people.get(id) ?? null };
  if (type === "member") return { type: "member", id, name: null };
  return { type: "system", id: "", name: null };
};

const TEAM_TITLES: Record<string, string> = {
  created: "Team created",
  updated: "Team details changed",
  member_invited: "Invited to a team",
  invitation_accepted: "Joined a team after accepting an invitation",
  invitation_declined: "Declined a team invitation",
  invitation_revoked: "A team invitation was withdrawn",
  member_added: "Added to a team",
  member_removed: "Removed from a team",
  member_left: "Left a team",
  member_role_changed: "Team role changed",
  ownership_transferred: "Team ownership transferred",
  archived: "Team archived",
  restored: "Team restored",
};

const PROFILE_TITLES: Record<string, string> = {
  "workspace.address_changed": "Changed workspace address",
  "workspace.branding_changed": "Updated workspace branding",
  "agent.created": "Agent created",
  "agent.updated": "Profile changed",
  "agent.deactivated": "Agent deactivated",
  "agent.reactivated": "Agent reactivated",
  "agent.avatar_changed": "Avatar changed",
};

async function emailEvents(
  caller: Caller,
  agent: ApiAgent,
  limit: number,
): Promise<ActivityEvent[]> {
  if (!canViewEmail(caller, agent)) return [];
  const rows = await db
    .select({
      id: messages.id,
      direction: messages.direction,
      subject: messages.subject,
      fromAddress: messages.fromAddress,
      fromName: messages.fromName,
      snippet: messages.snippet,
      receivedAt: messages.receivedAt,
      toJson: messages.toJson,
      ccJson: messages.ccJson,
      sizeBytes: messages.sizeBytes,
      attachmentCount: messages.attachmentCount,
      threadId: messages.threadId,
    })
    .from(messages)
    .where(and(eq(messages.workspaceId, caller.workspaceId), eq(messages.agentId, agent.id)))
    .orderBy(desc(messages.receivedAt), desc(messages.id))
    .limit(limit);
  const self = isSelf(caller, agent);
  return rows.map((m) => ({
    id: `email:${m.id}`,
    type: "email" as const,
    action: m.direction === "in" ? "received" : "sent",
    title: `${m.direction === "in" ? "Received" : "Sent"}: ${m.subject || "(no subject)"}`,
    at: m.receivedAt.toISOString(),
    actor: null,
    source: self
      ? `/v1/me/messages/${m.id}`
      : caller.actorType === "agent" && caller.keyAdmin
        ? `/v1/me/messages/${m.id}?agent=${agent.id}`
        : null,
    detail: {
      from: m.fromAddress,
      fromName: m.fromName,
      subject: m.subject,
      snippet: m.snippet,
      to: safeList(m.toJson),
      cc: safeList(m.ccJson),
      sizeBytes: m.sizeBytes,
      attachmentCount: m.attachmentCount,
      threadId: m.threadId,
      direction: m.direction,
    },
  }));
}

const safeList = (json: string): unknown[] => {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

async function fileEvents(caller: Caller, agent: ApiAgent): Promise<ActivityEvent[]> {
  const rows = await db
    .select({
      id: driveNodes.id,
      driveId: driveNodes.driveId,
      name: driveNodes.name,
      contentType: driveNodes.contentType,
      sizeBytes: driveNodes.sizeBytes,
      createdAt: driveNodes.createdAt,
      updatedAt: driveNodes.updatedAt,
      kind: drives.kind,
      driveName: drives.name,
      ownerAgentId: drives.ownerAgentId,
    })
    .from(driveNodes)
    .innerJoin(
      drives,
      and(eq(drives.workspaceId, driveNodes.workspaceId), eq(drives.id, driveNodes.driveId)),
    )
    .where(
      and(
        eq(driveNodes.workspaceId, caller.workspaceId),
        eq(driveNodes.createdByAgentId, agent.id),
        eq(driveNodes.kind, "file"),
      ),
    )
    .orderBy(desc(driveNodes.updatedAt))
    .limit(SCAN_CAP);
  if (rows.length === 0) return [];
  const sharedByAll = caller.admin || caller.readAll;
  const driveRows = [
    ...new Map(
      rows.map((r) => [
        r.driveId,
        {
          id: r.driveId,
          workspaceId: caller.workspaceId,
          kind: r.kind,
          ownerAgentId: r.ownerAgentId,
        } as typeof drives.$inferSelect,
      ]),
    ).values(),
  ];
  const roles = caller.agentId
    ? await rolesFor({ workspaceId: caller.workspaceId, agentId: caller.agentId }, driveRows)
    : new Map();
  const events: ActivityEvent[] = [];
  for (const r of rows) {
    const hasRole = roles.has(r.driveId);
    // A private file can also be read with an explicit agent selector by a workspace Admin key.
    const visible =
      r.kind === "private"
        ? r.ownerAgentId === caller.agentId || (caller.actorType === "agent" && caller.keyAdmin)
        : hasRole || sharedByAll;
    if (!visible) continue;
    const base = {
      type: "file" as const,
      actor: { type: "agent" as const, id: agent.id, name: agent.displayName },
      source: hasRole
        ? `/v1/drives/${r.driveId}/files/${r.id}`
        : caller.actorType === "agent" && caller.keyAdmin && r.kind === "private"
          ? `/v1/drives/${r.driveId}/files/${r.id}?agent=${agent.id}`
          : null,
      detail: {
        name: r.name,
        drive: { id: r.driveId, name: r.driveName, kind: r.kind },
        contentType: r.contentType,
        sizeBytes: r.sizeBytes,
      },
    };
    events.push({
      ...base,
      id: `file:${r.id}:created`,
      action: "created",
      title: `Created ${r.name}`,
      at: r.createdAt.toISOString(),
    });
    if (r.updatedAt.getTime() > r.createdAt.getTime()) {
      events.push({
        ...base,
        id: `file:${r.id}:edited`,
        action: "edited",
        title: `Edited ${r.name}`,
        at: r.updatedAt.toISOString(),
      });
    }
  }
  return events;
}

async function teamActionEvents(caller: Caller, agent: ApiAgent): Promise<ActivityEvent[]> {
  const visible = await visibleTeamIds(caller);
  const rows = await db
    .select()
    .from(teamEvents)
    .where(
      and(
        eq(teamEvents.workspaceId, caller.workspaceId),
        or(
          and(eq(teamEvents.actorType, "agent"), eq(teamEvents.actorId, agent.id)),
          eq(teamEvents.subjectAgentId, agent.id),
        ),
      ),
    )
    .orderBy(desc(teamEvents.createdAt), desc(teamEvents.id))
    .limit(SCAN_CAP);
  const shown = rows.filter((r) => visible === "all" || visible.has(r.teamId));
  if (shown.length === 0) return [];
  const [teamRows, people] = await Promise.all([
    db
      .select({ id: agentTeams.id, name: agentTeams.name })
      .from(agentTeams)
      .where(
        and(
          eq(agentTeams.workspaceId, caller.workspaceId),
          inArray(agentTeams.id, [...new Set(shown.map((r) => r.teamId))]),
        ),
      ),
    names(
      caller.workspaceId,
      shown.flatMap((r) => [r.actorId, r.subjectAgentId]),
    ),
  ]);
  const teamNames = new Map(teamRows.map((t) => [t.id, t.name]));
  return shown.map((r) => ({
    id: `team:${r.id}`,
    type: "team" as const,
    action: r.action,
    title: `${TEAM_TITLES[r.action] ?? r.action}: ${teamNames.get(r.teamId) ?? "team"}`,
    at: r.createdAt.toISOString(),
    actor: actorOf(people, r.actorType, r.actorId),
    source: `/v1/teams/${r.teamId}`,
    detail: {
      team: { id: r.teamId, name: teamNames.get(r.teamId) ?? "" },
      subject: r.subjectAgentId
        ? { id: r.subjectAgentId, name: people.get(r.subjectAgentId) ?? null }
        : null,
      ...parseDetail(r.detail),
    },
  }));
}

const parseDetail = (json: string): Record<string, unknown> => {
  try {
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
};

async function profileEvents(caller: Caller, agent: ApiAgent): Promise<ActivityEvent[]> {
  const rows = await db
    .select()
    .from(auditLog)
    .where(
      and(
        eq(auditLog.workspaceId, caller.workspaceId),
        or(
          and(eq(auditLog.targetType, "agent"), eq(auditLog.targetId, agent.id)),
          canViewEmail(caller, agent)
            ? and(
                eq(auditLog.targetType, "workspace"),
                eq(auditLog.actorType, "agent"),
                eq(auditLog.actorId, agent.id),
              )
            : undefined,
        ),
      ),
    )
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(SCAN_CAP);
  const people = await names(
    caller.workspaceId,
    rows.map((r) => r.actorId),
  );
  return rows
    .filter((r) => !r.action.startsWith("agent.role_"))
    .map((r) => ({
      id: `profile:${r.id}`,
      type: "profile" as const,
      action: r.action.replace(/^agent\./, ""),
      title: PROFILE_TITLES[r.action] ?? r.action,
      at: r.createdAt.toISOString(),
      actor: actorOf(people, r.actorType, r.actorId),
      source: null,
      detail: {},
    }));
}

/**
 * Searches the agent ran: where and through which interface, never the words searched for or what came back. Seen by the agent
 * itself and by operators (the same people who may read its mail); nobody else, so a search never tells another agent anything.
 */
async function searchActivity(caller: Caller, agent: ApiAgent): Promise<ActivityEvent[]> {
  if (!canViewEmail(caller, agent)) return [];
  const rows = await db
    .select()
    .from(searchEvents)
    .where(
      and(eq(searchEvents.workspaceId, caller.workspaceId), eq(searchEvents.agentId, agent.id)),
    )
    .orderBy(desc(searchEvents.createdAt), desc(searchEvents.id))
    .limit(SCAN_CAP);
  const people = await names(
    caller.workspaceId,
    rows.map((r) => r.actorId),
  );
  return rows.map((r) => ({
    id: `search:${r.id}`,
    type: "search" as const,
    action: "searched",
    title: `Searched ${r.scope}`,
    at: r.createdAt.toISOString(),
    actor: actorOf(people, r.actorType, r.actorId),
    source: null,
    detail: { scope: r.scope, via: r.via },
  }));
}

const keyTitles: Record<string, string> = {
  "api_key.issued": "Created access key",
  "api_key.revoked": "Revoked access key",
  "api_key.rotated": "Rotated access key",
  "agent.role_agent": "Changed role to Agent",
  "agent.role_admin": "Changed role to Admin",
};

async function accessEvents(caller: Caller, agent: ApiAgent): Promise<ActivityEvent[]> {
  if (!caller.keyAdmin && !isSelf(caller, agent)) return [];
  const rows = await db
    .select({ audit: auditLog, label: apiKeys.name, owner: apiKeys.agentId })
    .from(auditLog)
    .leftJoin(
      apiKeys,
      and(
        eq(auditLog.workspaceId, apiKeys.workspaceId),
        eq(auditLog.targetType, "api_key"),
        eq(auditLog.targetId, apiKeys.id),
      ),
    )
    .where(
      and(
        eq(auditLog.workspaceId, caller.workspaceId),
        inArray(auditLog.action, Object.keys(keyTitles)),
        or(
          eq(apiKeys.agentId, agent.id),
          and(eq(auditLog.targetType, "agent"), eq(auditLog.targetId, agent.id)),
          and(eq(auditLog.actorType, "agent"), eq(auditLog.actorId, agent.id)),
        ),
      ),
    )
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(SCAN_CAP);
  const people = await names(
    caller.workspaceId,
    rows.map((r) => r.audit.actorId),
  );
  return rows.map(({ audit: r, label, owner }) => ({
    id: `keys:${r.id}`,
    type: "keys",
    action: r.action,
    at: r.createdAt.toISOString(),
    title: [keyTitles[r.action], label].filter(Boolean).join(" · "),
    actor: actorOf(people, r.actorType, r.actorId),
    source: null,
    detail: { agentId: owner ?? r.targetId, target: r.targetId },
  }));
}

const byNewest = (a: ActivityEvent, b: ActivityEvent) =>
  a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at < b.at ? 1 : -1;

/** Every event the viewer may see, newest first. The per-type lists are capped; counts use the same lists. */
async function collect(
  caller: Caller,
  agent: ApiAgent,
  types: readonly ActivityType[],
): Promise<ActivityEvent[]> {
  const parts = await Promise.all([
    types.includes("email") ? emailEvents(caller, agent, SCAN_CAP) : [],
    types.includes("file") ? fileEvents(caller, agent) : [],
    types.includes("team") ? teamActionEvents(caller, agent) : [],
    planningActivity(
      caller,
      agent,
      (["calendar", "tasks"] as const).filter((k) => types.includes(k)),
    ),
    types.includes("database") ? databaseActivity(caller, agent) : [],
    types.includes("repo") ? repoProfileActivity(caller, agent) : [],
    types.includes("comment") ? commentEvents(caller, agent) : [],
    types.includes("search") ? searchActivity(caller, agent) : [],
    types.includes("keys") ? accessEvents(caller, agent) : [],
    types.includes("profile") ? profileEvents(caller, agent) : [],
  ]);
  return parts.flat().sort(byNewest);
}

export async function listActivity(
  caller: Caller,
  ref: string,
  query: {
    type?: ActivityType | undefined;
    cursor?: string | undefined;
    limit?: number | undefined;
  },
) {
  const agent = await subjectOf(caller, ref);
  const events = await collect(caller, agent, query.type ? [query.type] : ACTIVITY_TYPES);
  return page(events, query.cursor, query.limit, 25);
}

/** One event with its details, under the same access checks as the list (an event the viewer may not see is a 404). */
export async function getActivityEvent(
  caller: Caller,
  ref: string,
  eventId: string,
): Promise<ActivityEvent> {
  const agent = await subjectOf(caller, ref);
  const type = eventId.split(":")[0] as ActivityType;
  if (!ACTIVITY_TYPES.includes(type)) throw notFound();
  const events = await collect(caller, agent, [type]);
  const event = events.find((e) => e.id === eventId);
  if (!event) throw notFound();
  return event;
}

/** Counts only, for badges. */
export async function activityCounts(caller: Caller, ref: string) {
  return (await getProfile(caller, ref)).counts;
}

// --- avatar ---

export async function setAvatar(
  caller: Caller,
  ref: string,
  input: { [K in keyof Avatar]?: Avatar[K] | undefined },
): Promise<ApiAgent> {
  const agent = await subjectOf(caller, ref);
  if (!canEditAvatar(caller, agent)) {
    throw new ApiProblem(
      403,
      "forbidden",
      "Only the agent itself or a workspace admin can change its avatar",
    );
  }
  if (agent.status === "deactivated") {
    throw new ApiProblem(409, "agent_deactivated", "A deactivated agent cannot be changed");
  }
  const next = {
    shape: input.shape ?? agent.avatar.shape,
    eyes: input.eyes ?? agent.avatar.eyes,
    color: input.color ?? agent.avatar.color,
  };
  if (
    !AVATAR_SHAPES.includes(next.shape) ||
    !AVATAR_EYES.includes(next.eyes) ||
    !AVATAR_COLORS.includes(next.color)
  ) {
    throw new ApiProblem(400, "invalid_request", "Unknown shape, eyes or color");
  }
  const at = new Date();
  await atomic([
    db
      .update(agents)
      .set({ avatarShape: next.shape, avatarEyes: next.eyes, avatarColor: next.color })
      .where(and(eq(agents.workspaceId, caller.workspaceId), eq(agents.id, agent.id))),
    auditEntry(caller, "agent.avatar_changed", "agent", agent.id, at),
  ]);
  return getAgentByRef(caller, agent.id);
}

export async function randomizeAvatar(caller: Caller, ref: string): Promise<ApiAgent> {
  return setAvatar(caller, ref, randomAvatar());
}
