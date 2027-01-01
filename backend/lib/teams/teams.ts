/** Teams: directory, details, create, edit, transfer, archive and restore. */
import { agents, agentTeamInvitations, agentTeamMembers, agentTeams, driveGrants } from "@schema";
import { and, asc, count, eq, inArray, sql } from "void/db";

import { ALL_AGENTS_NAME, TEAM_LIMIT } from "@/lib/teams/rules";
import type { TeamRole } from "@/lib/teams/rules";
import { db } from "@/server/database";

import { ApiProblem } from "../api/problem";
import { newId } from "../ids";
import { agentsById } from "./agents-by-id";
import type { Caller } from "./caller";
import {
  abilities,
  activeAgent,
  changeable,
  cleanDescription,
  cleanTeamName,
  ensureAllAgents,
  forbid,
  memberRow,
  openTeam,
  page,
  recordTeam,
  teamError,
  runBatch,
} from "./model";
import type { Abilities, MemberRow, TeamRow } from "./model";

export type TeamInfo = {
  id: string;
  name: string;
  description: string;
  kind: "custom" | "all_agents";
  default: boolean;
  automatic: boolean;
  status: "active" | "archived";
  memberCount: number;
  owner: {
    avatar: import("@/lib/agent/avatar").Avatar;
    id: string;
    slug: string;
    name: string;
  } | null;
  /** The caller's role in this team; null for an admin or reader who is not a member. */
  role: TeamRole | null;
  can: Abilities;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
};

export type Warning = { code: string; message: string; count: number };

/** Team rows as the caller sees them: counts, owner, the caller's role and what they may do. */
export async function describeTeams(caller: Caller, rows: TeamRow[]): Promise<TeamInfo[]> {
  if (rows.length === 0) return [];
  const customIds = rows.filter((t) => t.kind === "custom").map((t) => t.id);
  const [members, [activeCount], mine] = await Promise.all([
    customIds.length > 0
      ? db
          .select({
            teamId: agentTeamMembers.teamId,
            agentId: agentTeamMembers.agentId,
            role: agentTeamMembers.role,
            status: agents.status,
          })
          .from(agentTeamMembers)
          .innerJoin(
            agents,
            and(
              eq(agents.workspaceId, agentTeamMembers.workspaceId),
              eq(agents.id, agentTeamMembers.agentId),
            ),
          )
          .where(
            and(
              eq(agentTeamMembers.workspaceId, caller.workspaceId),
              inArray(agentTeamMembers.teamId, customIds),
            ),
          )
      : [],
    db
      .select({ n: count() })
      .from(agents)
      .where(and(eq(agents.workspaceId, caller.workspaceId), eq(agents.status, "active"))),
    caller.agentId
      ? db
          .select()
          .from(agentTeamMembers)
          .where(
            and(
              eq(agentTeamMembers.workspaceId, caller.workspaceId),
              eq(agentTeamMembers.agentId, caller.agentId),
            ),
          )
      : ([] as MemberRow[]),
  ]);
  const owners = new Map(
    members.filter((m) => m.role === "owner").map((m) => [m.teamId, m.agentId]),
  );
  const people = await agentsById(caller.workspaceId, [...owners.values()]);
  const myRole = new Map(mine.map((m) => [m.teamId, m.role]));
  return rows.map((team) => {
    const role: TeamRole | null =
      team.kind === "all_agents"
        ? caller.agentId
          ? "member"
          : null
        : (myRole.get(team.id) ?? null);
    const ownerId = owners.get(team.id);
    const owner = ownerId ? people.get(ownerId) : undefined;
    return {
      id: team.id,
      name: team.name,
      description: team.description,
      kind: team.kind,
      default: team.kind === "all_agents",
      automatic: team.kind === "all_agents",
      status: team.status,
      memberCount:
        team.kind === "all_agents"
          ? (activeCount?.n ?? 0)
          : members.filter((m) => m.teamId === team.id && m.status === "active").length,
      owner: owner
        ? { avatar: owner.avatar, id: owner.id, slug: owner.slug, name: owner.displayName }
        : null,
      role,
      can: abilities(team, { role, admin: caller.admin, readAll: caller.readAll }),
      createdAt: team.createdAt.toISOString(),
      updatedAt: team.updatedAt.toISOString(),
      archivedAt: team.archivedAt ? team.archivedAt.toISOString() : null,
    };
  });
}

export type TeamQuery = {
  q?: string | undefined;
  status?: "active" | "archived" | "all" | undefined;
  mine?: boolean | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};

/** The directory the caller may see: All Agents first (Default), then by name. Agents see their own teams; admins see all. */
export async function listTeams(caller: Caller, query: TeamQuery) {
  await ensureAllAgents(caller.workspaceId);
  const rows = await db
    .select()
    .from(agentTeams)
    .where(eq(agentTeams.workspaceId, caller.workspaceId))
    .orderBy(asc(agentTeams.name), asc(agentTeams.id));
  const all = await describeTeams(caller, rows);
  const q = query.q?.trim().toLowerCase();
  const status = query.status ?? "active";
  const visible = all.filter((t) => {
    if (!(caller.readAll || t.role !== null)) return false;
    if (status !== "all" && t.status !== status) return false;
    if (query.mine && t.role === null) return false;
    return !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q);
  });
  visible.sort((a, b) => Number(b.default) - Number(a.default) || a.name.localeCompare(b.name));
  const { items, next } = page(visible, query.cursor, query.limit);
  return { teams: items, next, total: visible.length };
}

export async function getTeam(caller: Caller, teamId: string): Promise<TeamInfo> {
  const { team } = await openTeam(caller, teamId);
  return (await describeTeams(caller, [team]))[0] as TeamInfo;
}

const nameTaken = (): ApiProblem =>
  new ApiProblem(409, "name_taken", "A team with that name already exists in this workspace");

/**
 * A new custom team with exactly one Owner. An active agent that may create teams owns what it creates; a workspace
 * admin must name an active agent of the workspace as owner (ownerId), unless it is an agent key creating for itself.
 */
export async function createTeam(
  caller: Caller,
  input: { name: string; description: string; ownerId?: string | undefined },
): Promise<TeamInfo> {
  await ensureAllAgents(caller.workspaceId);
  const name = cleanTeamName(input.name);
  const description = cleanDescription(input.description);
  if (name.toLowerCase() === ALL_AGENTS_NAME.toLowerCase()) throw nameTaken();

  let ownerId = input.ownerId;
  if (!ownerId) {
    if (!caller.agentId) {
      throw new ApiProblem(
        400,
        "owner_required",
        "A workspace admin must choose an active agent as the team's owner (ownerId)",
      );
    }
    ownerId = caller.agentId;
  }
  if (ownerId !== caller.agentId) {
    forbid(caller.admin, "Only a workspace admin can create a team for another agent");
  }
  const owner = await activeAgent(caller.workspaceId, ownerId);
  if (caller.agentId && ownerId === caller.agentId && !caller.admin) {
    const [self] = await db
      .select({ allowed: agents.canCreateTeams })
      .from(agents)
      .where(and(eq(agents.workspaceId, caller.workspaceId), eq(agents.id, caller.agentId)))
      .limit(1);
    forbid(Boolean(self?.allowed), "This agent may not create teams");
  }
  const [{ n } = { n: 0 }] = await db
    .select({ n: count() })
    .from(agentTeams)
    .where(and(eq(agentTeams.workspaceId, caller.workspaceId), eq(agentTeams.kind, "custom")));
  if (n >= TEAM_LIMIT) {
    throw new ApiProblem(
      409,
      "team_limit",
      `A workspace can have ${TEAM_LIMIT} teams, archived ones included`,
    );
  }

  const id = newId("tm");
  const at = new Date();
  try {
    await runBatch([
      db.insert(agentTeams).values({
        id,
        workspaceId: caller.workspaceId,
        name,
        nameKey: name.toLowerCase(),
        description,
        createdAt: at,
        updatedAt: at,
      }),
      db.insert(agentTeamMembers).values({
        workspaceId: caller.workspaceId,
        teamId: id,
        agentId: owner.id,
        role: "owner",
        createdAt: at,
      }),
      ...recordTeam(caller, id, "created", {
        subjectAgentId: owner.id,
        detail: { name, owner: owner.slug },
        at,
      }),
    ]);
  } catch (error) {
    if (
      (
        await db
          .select({ id: agentTeams.id })
          .from(agentTeams)
          .where(
            and(
              eq(agentTeams.workspaceId, caller.workspaceId),
              eq(agentTeams.nameKey, name.toLowerCase()),
            ),
          )
          .limit(1)
      ).length > 0
    ) {
      throw nameTaken();
    }
    throw error;
  }
  return getTeam(caller, id);
}

export async function updateTeam(
  caller: Caller,
  teamId: string,
  patch: { name?: string | undefined; description?: string | undefined },
): Promise<TeamInfo> {
  const { team, standing } = await openTeam(caller, teamId);
  if (team.kind === "all_agents") throw teamError.automatic();
  forbid(
    standing.admin || standing.role === "owner" || standing.role === "manager",
    "Only the owner, a manager or a workspace admin can edit this team",
  );
  changeable(team);
  const set: Partial<typeof agentTeams.$inferInsert> = {};
  const changes: Record<string, { from: string; to: string }> = {};
  if (patch.name !== undefined) {
    const name = cleanTeamName(patch.name);
    if (name.toLowerCase() === ALL_AGENTS_NAME.toLowerCase()) throw nameTaken();
    if (name !== team.name) {
      set.name = name;
      set.nameKey = name.toLowerCase();
      changes.name = { from: team.name, to: name };
    }
  }
  if (patch.description !== undefined) {
    const description = cleanDescription(patch.description);
    if (description !== team.description) {
      set.description = description;
      changes.description = { from: team.description, to: description };
    }
  }
  if (Object.keys(changes).length === 0) return getTeam(caller, teamId);
  const at = new Date();
  try {
    await runBatch([
      db
        .update(agentTeams)
        .set({ ...set, updatedAt: at })
        .where(and(eq(agentTeams.workspaceId, caller.workspaceId), eq(agentTeams.id, teamId))),
      ...recordTeam(caller, teamId, "updated", { detail: { changes }, at }),
    ]);
  } catch (error) {
    if (
      set.nameKey &&
      (
        await db
          .select({ id: agentTeams.id })
          .from(agentTeams)
          .where(
            and(
              eq(agentTeams.workspaceId, caller.workspaceId),
              eq(agentTeams.nameKey, set.nameKey),
            ),
          )
          .limit(1)
      ).length > 0
    ) {
      throw nameTaken();
    }
    throw error;
  }
  return getTeam(caller, teamId);
}

const ownerOf = async (workspaceId: string, teamId: string): Promise<string | null> =>
  (
    await db
      .select({ agentId: agentTeamMembers.agentId })
      .from(agentTeamMembers)
      .where(
        and(
          eq(agentTeamMembers.workspaceId, workspaceId),
          eq(agentTeamMembers.teamId, teamId),
          eq(agentTeamMembers.role, "owner"),
        ),
      )
      .limit(1)
  )[0]?.agentId ?? null;

const noOwnerNow = (teamId: string) =>
  sql`NOT EXISTS (SELECT 1 FROM agent_team_members o WHERE o.team_id = ${teamId} AND o.role = 'owner')`;

/**
 * Hands the team to an active agent: the new Owner and the old Owner's demotion to Member happen together, and the team
 * always has exactly one Owner. The new owner is a current member or any other active agent of the workspace (who is
 * then added), which is also the way an admin gives an ownerless team a replacement.
 */
export async function transferTeam(
  caller: Caller,
  teamId: string,
  newOwnerId: string,
): Promise<TeamInfo> {
  const { team, standing } = await openTeam(caller, teamId);
  if (team.kind === "all_agents") throw teamError.automatic();
  forbid(
    standing.admin || standing.role === "owner",
    "Only the owner or a workspace admin can transfer this team",
  );
  changeable(team);
  const next = await activeAgent(caller.workspaceId, newOwnerId);
  const current = await ownerOf(caller.workspaceId, teamId);
  if (!standing.admin && current !== caller.agentId) {
    throw new ApiProblem(409, "ownership_changed", "The team owner changed. Reload and try again");
  }
  if (current === next.id) {
    throw new ApiProblem(409, "already_owner", "That agent already owns this team");
  }
  const existing = await memberRow(caller.workspaceId, teamId, next.id);
  const at = new Date();
  await runBatch([
    ...(current
      ? [
          db
            .update(agentTeamMembers)
            .set({ role: "member" })
            .where(
              and(
                eq(agentTeamMembers.teamId, teamId),
                eq(agentTeamMembers.agentId, current),
                eq(agentTeamMembers.role, "owner"),
              ),
            ),
        ]
      : []),
    db
      .insert(agentTeamMembers)
      .values({
        workspaceId: caller.workspaceId,
        teamId,
        agentId: next.id,
        role: "member",
        createdAt: at,
      })
      .onConflictDoNothing(),
    db
      .update(agentTeamMembers)
      .set({ role: "owner" })
      .where(
        and(
          eq(agentTeamMembers.teamId, teamId),
          eq(agentTeamMembers.agentId, next.id),
          noOwnerNow(teamId),
        ),
      ),
    db
      .update(agentTeamInvitations)
      .set({ status: "invalidated", respondedAt: at })
      .where(
        and(
          eq(agentTeamInvitations.teamId, teamId),
          eq(agentTeamInvitations.agentId, next.id),
          eq(agentTeamInvitations.status, "pending"),
        ),
      ),
  ]);
  const owner = await ownerOf(caller.workspaceId, teamId);
  if (owner !== next.id) {
    // Someone else changed the team at the same moment. Never leave it without an owner.
    if (!owner && current) {
      await db
        .update(agentTeamMembers)
        .set({ role: "owner" })
        .where(
          and(
            eq(agentTeamMembers.teamId, teamId),
            eq(agentTeamMembers.agentId, current),
            noOwnerNow(teamId),
          ),
        );
    }
    throw new ApiProblem(
      409,
      "ownership_changed",
      "The team changed while you were transferring it. Reload and try again",
    );
  }
  await runBatch([
    ...recordTeam(caller, teamId, "ownership_transferred", {
      subjectAgentId: next.id,
      detail: { from: current, to: next.id, added: !existing },
      at,
    }),
  ]);
  return getTeam(caller, teamId);
}

export type TeamWithWarnings = { team: TeamInfo; warnings: Warning[] };

async function retainedGrants(workspaceId: string, teamId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(driveGrants)
    .where(
      and(
        eq(driveGrants.workspaceId, workspaceId),
        eq(driveGrants.subjectType, "team"),
        eq(driveGrants.subjectId, teamId),
      ),
    );
  return row?.n ?? 0;
}

/** Reversible: access derived from membership stops, pending invitations are invalidated, membership history stays. Repeating it changes nothing. */
export async function archiveTeam(caller: Caller, teamId: string): Promise<TeamWithWarnings> {
  const { team, standing } = await openTeam(caller, teamId);
  if (team.kind === "all_agents") throw teamError.automatic();
  if (team.status === "archived") return { team: await getTeam(caller, teamId), warnings: [] };
  forbid(
    standing.admin || standing.role === "owner",
    "Only the owner or a workspace admin can archive this team",
  );
  const at = new Date();
  const pending = await db
    .select({ id: agentTeamInvitations.id })
    .from(agentTeamInvitations)
    .where(
      and(eq(agentTeamInvitations.teamId, teamId), eq(agentTeamInvitations.status, "pending")),
    );
  await runBatch([
    db
      .update(agentTeams)
      .set({ status: "archived", archivedAt: at, updatedAt: at })
      .where(
        and(
          eq(agentTeams.workspaceId, caller.workspaceId),
          eq(agentTeams.id, teamId),
          eq(agentTeams.status, "active"),
        ),
      ),
    db
      .update(agentTeamInvitations)
      .set({ status: "invalidated", respondedAt: at })
      .where(
        and(eq(agentTeamInvitations.teamId, teamId), eq(agentTeamInvitations.status, "pending")),
      ),
    ...recordTeam(caller, teamId, "archived", {
      detail: { invalidatedInvitations: pending.length },
      at,
    }),
  ]);
  const grants = await retainedGrants(caller.workspaceId, teamId);
  const warnings: Warning[] = grants
    ? [
        {
          code: "drive_grants_suspended",
          count: grants,
          message: `${grants} Shared Drive grant(s) to this team stay on file but give no access while it is archived`,
        },
      ]
    : [];
  return { team: await getTeam(caller, teamId), warnings };
}

/** Brings membership back as it was. The team needs an active owner: an admin may name a replacement (ownerId). */
export async function restoreTeam(
  caller: Caller,
  teamId: string,
  ownerId?: string,
): Promise<TeamWithWarnings> {
  const { team, standing } = await openTeam(caller, teamId);
  if (team.kind === "all_agents") throw teamError.automatic();
  if (team.status === "active") return { team: await getTeam(caller, teamId), warnings: [] };
  forbid(
    standing.admin || standing.role === "owner",
    "Only the owner or a workspace admin can restore this team",
  );
  const current = await ownerOf(caller.workspaceId, teamId);
  const currentActive = current
    ? (await agentsById(caller.workspaceId, [current])).get(current)?.status === "active"
    : false;
  if (ownerId && ownerId !== current) {
    forbid(caller.admin, "Only a workspace admin can choose a new owner while restoring");
  }
  if (!currentActive && !ownerId) {
    throw new ApiProblem(
      409,
      "owner_inactive",
      "The team's owner is no longer active. A workspace admin can restore it with a new owner (ownerId)",
    );
  }
  const replacement =
    ownerId && ownerId !== current ? await activeAgent(caller.workspaceId, ownerId) : null;
  const at = new Date();
  await runBatch([
    db
      .update(agentTeams)
      .set({ status: "active", archivedAt: null, updatedAt: at })
      .where(
        and(
          eq(agentTeams.workspaceId, caller.workspaceId),
          eq(agentTeams.id, teamId),
          eq(agentTeams.status, "archived"),
        ),
      ),
    ...(replacement
      ? [
          ...(current
            ? [
                db
                  .update(agentTeamMembers)
                  .set({ role: "member" })
                  .where(
                    and(
                      eq(agentTeamMembers.teamId, teamId),
                      eq(agentTeamMembers.agentId, current),
                      eq(agentTeamMembers.role, "owner"),
                    ),
                  ),
              ]
            : []),
          db
            .insert(agentTeamMembers)
            .values({
              workspaceId: caller.workspaceId,
              teamId,
              agentId: replacement.id,
              role: "member",
              createdAt: at,
            })
            .onConflictDoNothing(),
          db
            .update(agentTeamMembers)
            .set({ role: "owner" })
            .where(
              and(
                eq(agentTeamMembers.teamId, teamId),
                eq(agentTeamMembers.agentId, replacement.id),
                noOwnerNow(teamId),
              ),
            ),
        ]
      : []),
    ...recordTeam(caller, teamId, "restored", {
      subjectAgentId: replacement?.id,
      detail: { newOwner: replacement?.id ?? null },
      at,
    }),
  ]);
  const grants = await retainedGrants(caller.workspaceId, teamId);
  const warnings: Warning[] = grants
    ? [
        {
          code: "drive_grants_retained",
          count: grants,
          message: `${grants} Shared Drive grant(s) to this team are active again: its members regain that access`,
        },
      ]
    : [];
  return { team: await getTeam(caller, teamId), warnings };
}
