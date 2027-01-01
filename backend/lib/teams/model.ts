import { agents, agentTeamMembers, agentTeams, teamEvents } from "@schema";
import { and, eq, inArray, or } from "void/db";

import {
  ALL_AGENTS_NAME,
  allAgentsId,
  TEAM_DESCRIPTION_MAX,
  TEAM_NAME_MAX,
} from "@/lib/teams/rules";
import type { TeamRole } from "@/lib/teams/rules";
import { readOnly } from "@/server/cutover";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { ApiProblem, notFound } from "../api/problem";
import { newId } from "../ids";
/**
 * What a team is, who may see and do what, and how every change is recorded. All team services build on this.
 * Rules : All Agents is automatic and untouchable; a custom team has stored members with one
 * Owner; an archived team keeps its rows but confers nothing; every change writes its team event and audit row in
 * the same batch as the change.
 */
import { avatarColumn } from "../workspace/sharing";
import type { Caller } from "./caller";

export type TeamRow = typeof agentTeams.$inferSelect;
export type MemberRow = typeof agentTeamMembers.$inferSelect;

/** The insert of a workspace's All Agents team; repeating it changes nothing (one per workspace, stable id). */
export const allAgentsInsert = (workspaceId: string, at = new Date()) =>
  db
    .insert(agentTeams)
    .values({
      id: allAgentsId(workspaceId),
      workspaceId,
      name: ALL_AGENTS_NAME,
      nameKey: ALL_AGENTS_NAME.toLowerCase(),
      description: "Every active agent of the workspace, automatically.",
      kind: "all_agents",
      createdAt: at,
      updatedAt: at,
    })
    .onConflictDoNothing();

/** Makes sure the workspace has its All Agents team (older and new workspaces alike). Safe to repeat and to run at once. */
export async function ensureAllAgents(workspaceId: string): Promise<void> {
  if (!readOnly()) await allAgentsInsert(workspaceId);
}

export const teamError = {
  archived: () => new ApiProblem(409, "team_archived", "This team is archived. Restore it first"),
  automatic: () =>
    new ApiProblem(
      409,
      "automatic_team",
      "All Agents is automatic: it cannot be renamed, archived, transferred, joined or left, and its members cannot be edited",
    ),
  notMember: () => new ApiProblem(404, "not_found", "Not found"),
  forbidden: (message = "You are not allowed to do that in this team") =>
    new ApiProblem(403, "forbidden", message),
};

export async function loadTeamRow(workspaceId: string, teamId: string): Promise<TeamRow | null> {
  return (
    (
      await db
        .select()
        .from(agentTeams)
        .where(and(eq(agentTeams.workspaceId, workspaceId), eq(agentTeams.id, teamId)))
        .limit(1)
    )[0] ?? null
  );
}

export async function memberRow(
  workspaceId: string,
  teamId: string,
  agentId: string,
): Promise<MemberRow | null> {
  return (
    (
      await db
        .select()
        .from(agentTeamMembers)
        .where(
          and(
            eq(agentTeamMembers.workspaceId, workspaceId),
            eq(agentTeamMembers.teamId, teamId),
            eq(agentTeamMembers.agentId, agentId),
          ),
        )
        .limit(1)
    )[0] ?? null
  );
}

/** What the caller is in this team: a role (All Agents counts every agent as a Member), and whether they administer it. */
export type Standing = { role: TeamRole | null; admin: boolean; readAll: boolean };

export async function standingIn(caller: Caller, team: TeamRow): Promise<Standing> {
  let role: TeamRole | null = null;
  if (caller.agentId) {
    if (team.kind === "all_agents") role = "member";
    else role = (await memberRow(caller.workspaceId, team.id, caller.agentId))?.role ?? null;
  }
  return { role, admin: caller.admin, readAll: caller.readAll };
}

export const sees = (s: Standing): boolean => s.admin || s.readAll || s.role !== null;

/** What the caller may do in this team right now (an archived team allows only restore and reading). */
export function abilities(team: TeamRow, s: Standing) {
  const custom = team.kind === "custom";
  const active = team.status === "active";
  const owner = s.role === "owner";
  const lead = s.admin || owner;
  const manage = lead || s.role === "manager";
  return {
    edit: custom && active && manage,
    invite: custom && active && manage,
    removeMembers: custom && active && manage,
    changeRoles: custom && active && lead,
    transfer: custom && active && lead,
    archive: custom && active && lead,
    restore: custom && !active && lead,
    leave: custom && active && (s.role === "member" || s.role === "manager"),
    viewActivity: s.admin || s.readAll || owner || s.role === "manager",
  };
}
export type Abilities = ReturnType<typeof abilities>;

/** The team and the caller's standing in it; 404 for an unknown team and for one the caller may not see. */
export async function openTeam(
  caller: Caller,
  teamId: string,
): Promise<{ team: TeamRow; standing: Standing; can: Abilities }> {
  await ensureAllAgents(caller.workspaceId);
  const team = await loadTeamRow(caller.workspaceId, teamId);
  if (!team) throw notFound();
  const standing = await standingIn(caller, team);
  if (!sees(standing)) throw notFound();
  return { team, standing, can: abilities(team, standing) };
}

/** A custom team that can be changed: refuses All Agents and archived teams. */
export function changeable(team: TeamRow): void {
  if (team.kind === "all_agents") throw teamError.automatic();
  if (team.status === "archived") throw teamError.archived();
}

export const forbid = (allowed: boolean, message?: string): void => {
  if (!allowed) throw teamError.forbidden(message);
};

export function cleanTeamName(raw: string): string {
  const name = raw.trim().replaceAll(/\s+/g, " ");
  if (!name || /\p{Cc}/u.test(name)) {
    throw new ApiProblem(400, "invalid_request", "name: Give the team a name without line breaks");
  }
  if (name.length > TEAM_NAME_MAX) {
    throw new ApiProblem(400, "invalid_request", `name: At most ${TEAM_NAME_MAX} characters`);
  }
  return name;
}

export function cleanDescription(raw: string): string {
  const text = raw.trim();
  if (/\p{Cc}/u.test(text.replaceAll(/[\n\t]/g, ""))) {
    throw new ApiProblem(400, "invalid_request", "description: No control characters");
  }
  if (text.length > TEAM_DESCRIPTION_MAX) {
    throw new ApiProblem(
      400,
      "invalid_request",
      `description: At most ${TEAM_DESCRIPTION_MAX} characters`,
    );
  }
  return text;
}

/** The team event and audit row of one change; add both to the batch of the change. */
export function recordTeam(
  caller: Caller,
  teamId: string,
  action: string,
  opts: {
    subjectAgentId?: string | undefined;
    detail?: Record<string, unknown> | undefined;
    at: Date;
  },
) {
  return [
    db.insert(teamEvents).values({
      id: newId("te"),
      workspaceId: caller.workspaceId,
      teamId,
      actorType: caller.actorType,
      actorId: caller.actorId,
      action,
      subjectAgentId: opts.subjectAgentId ?? "",
      detail: JSON.stringify(opts.detail ?? {}),
      createdAt: opts.at,
    }),
    auditEntry(caller, `team.${action}`, "team", teamId, opts.at),
  ] as const;
}

/** Run changes as one transaction; the list may be built from conditional parts, so it is not a fixed tuple. */
export async function runBatch(statements: unknown[]): Promise<void> {
  if (statements.length === 0) return;
  await atomic(statements as Parameters<typeof atomic>[0]);
}

export type AgentLite = {
  avatar: import("@/lib/agent/avatar").Avatar;
  id: string;
  slug: string;
  displayName: string;
  status: "active" | "suspended" | "deactivated";
};

/** Agents of the workspace by id (unknown ids are simply missing). */
export async function agentsById(
  workspaceId: string,
  ids: string[],
): Promise<Map<string, AgentLite>> {
  const wanted = [...new Set(ids.filter(Boolean))];
  if (wanted.length === 0) return new Map();
  const rows = await db
    .select({
      id: agents.id,
      slug: agents.slug,
      displayName: agents.displayName,
      status: agents.status,
      avatar: avatarColumn,
    })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), inArray(agents.id, wanted)));
  return new Map(rows.map((r) => [r.id, r]));
}

export async function activeAgent(workspaceId: string, agentId: string): Promise<AgentLite> {
  const found = (await agentsById(workspaceId, [agentId])).get(agentId);
  if (!found || found.status !== "active") {
    throw new ApiProblem(422, "invalid_agent", "Pick an active agent of this workspace");
  }
  return found;
}

/** An agent given as an id or as a slug, as its id; an unknown reference stays as it is and fails where it is used. */
export async function agentIdOf(workspaceId: string, ref: string): Promise<string> {
  const [row] = await db
    .select({ id: agents.id })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), or(eq(agents.id, ref), eq(agents.slug, ref))))
    .limit(1);
  return row?.id ?? ref;
}

/** A page of a list: the cursor is the number of items already seen. */
export function page<T>(
  items: T[],
  cursor: string | undefined,
  limit: number | undefined,
  fallback = 20,
): { items: T[]; next: string | null } {
  const start = Math.max(0, Number.parseInt(cursor ?? "0", 10) || 0);
  const size = limit ?? fallback;
  const slice = items.slice(start, start + size);
  return { items: slice, next: start + size < items.length ? String(start + size) : null };
}
