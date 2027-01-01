/**
 * Who may do what in a database. Roles, from least to most: Viewer, Commenter, Editor, Owner. A grant names one agent
 * or one agent team (All Agents is every active agent), one person of the workspace, or the whole workspace (every
 * agent and every member); a caller with several grants gets the highest. There is no
 * implicit access: a personal database starts with its creator as the only owner, and admins have no automatic role.
 * Every function refuses with the safe 404 what the caller cannot see.
 */
import {
  agentTeamMembers,
  agentTeams,
  databaseGrants,
  databaseInstances,
  databases,
  workspaces,
} from "@schema";
import type { SQL } from "drizzle-orm";
import { and, eq, inArray, or, sql } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";

import { ApiProblem, notFound } from "../api/problem";

export type Who = {
  workspaceId: string;
  agentId: string;
  /** The signed-in person (users.id) when the call comes from the console; agent keys have none. */ userId?: string;
};
export const ROLES = ["viewer", "commenter", "editor", "owner"] as const;
export type Role = (typeof ROLES)[number];
export type DatabaseRow = typeof databases.$inferSelect;
export type InstanceRow = typeof databaseInstances.$inferSelect;

const RANK: Record<Role, number> = { viewer: 1, commenter: 2, editor: 3, owner: 4 };
export const atLeast = (role: Role, needed: Role): boolean => RANK[role] >= RANK[needed];
const higher = (a: Role | null, b: Role): Role => (a && RANK[a] >= RANK[b] ? a : b);

/** What each role may do. */
export const can = {
  read: (role: Role) => atLeast(role, "viewer"),
  comment: (role: Role) => atLeast(role, "commenter"),
  write: (role: Role) => atLeast(role, "editor"),
  manage: (role: Role) => role === "owner",
};

/** Active custom teams this agent belongs to; an archived team confers nothing. */
const teamsOf = (who: Who) =>
  db
    .select({ id: agentTeamMembers.teamId })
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
        eq(agentTeamMembers.workspaceId, who.workspaceId),
        eq(agentTeamMembers.agentId, who.agentId),
        eq(agentTeams.status, "active"),
      ),
    );

/**
 * The condition "a grant that applies to this caller": the agent's own, one of an active team it is in, All Agents,
 * the whole workspace (agents and people), or, for a signed-in console person, a grant to that person.
 */
export const grantApplies = (who: Who): SQL | undefined =>
  or(
    and(eq(databaseGrants.subjectType, "agent"), eq(databaseGrants.subjectId, who.agentId)),
    and(
      eq(databaseGrants.subjectType, "team"),
      or(
        inArray(databaseGrants.subjectId, teamsOf(who)),
        eq(databaseGrants.subjectId, allAgentsId(who.workspaceId)),
      ),
    ),
    and(eq(databaseGrants.subjectType, "workspace"), eq(databaseGrants.subjectId, who.workspaceId)),
    who.userId
      ? and(eq(databaseGrants.subjectType, "user"), eq(databaseGrants.subjectId, who.userId))
      : undefined,
  );

/** The role this agent has on each of these databases (direct and team grants coexist; the highest applies). */
export async function rolesFor(who: Who, rows: DatabaseRow[]): Promise<Map<string, Role>> {
  const roles = new Map<string, Role>();
  if (rows.length === 0) return roles;
  const grants = await db
    .select({ databaseId: databaseGrants.databaseId, role: databaseGrants.role })
    .from(databaseGrants)
    .where(
      and(
        eq(databaseGrants.workspaceId, who.workspaceId),
        inArray(
          databaseGrants.databaseId,
          rows.map((d) => d.id),
        ),
        grantApplies(who),
      ),
    );
  for (const g of grants) roles.set(g.databaseId, higher(roles.get(g.databaseId) ?? null, g.role));
  return roles;
}

export async function ensureTeamUuid(workspaceId: string): Promise<string> {
  const read = async (): Promise<string | null> =>
    (
      await db
        .select({ id: workspaces.teamUuid })
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId))
        .limit(1)
    )[0]?.id ?? null;
  const existing = await read();
  if (existing) return existing;
  await db
    .update(workspaces)
    .set({ teamUuid: crypto.randomUUID() })
    .where(and(eq(workspaces.id, workspaceId), sql`${workspaces.teamUuid} IS NULL`));
  const filled = await read();
  if (!filled) throw new Error(`Workspace ${workspaceId} has no team UUID`);
  return filled;
}

export type Opened = { database: DatabaseRow; instance: InstanceRow; role: Role };

/** One database this agent may see, with its role and D1 mapping; the safe 404 otherwise (also when it is archived and `allowArchived` is off). */
export async function openDatabase(
  who: Who,
  databaseId: string,
  options: { allowArchived?: boolean } = {},
): Promise<Opened> {
  const [database] = await db
    .select()
    .from(databases)
    .where(and(eq(databases.workspaceId, who.workspaceId), eq(databases.id, databaseId)))
    .limit(1);
  const role = database && (await rolesFor(who, [database])).get(database.id);
  if (!database || !role) throw notFound();
  if (database.status === "archived" && !options.allowArchived) throw notFound();
  const [instance] = await db
    .select()
    .from(databaseInstances)
    .where(
      and(
        eq(databaseInstances.workspaceId, who.workspaceId),
        eq(databaseInstances.databaseId, database.id),
      ),
    )
    .limit(1);
  if (!instance) throw notFound();
  return { database, instance, role };
}

export const forbidden = (message: string): ApiProblem => new ApiProblem(403, "forbidden", message);
export function need(role: Role, needed: Role, what: string): void {
  if (!atLeast(role, needed)) {
    const title = needed[0]!.toUpperCase() + needed.slice(1);
    throw forbidden(
      `${what} needs the ${title} role${needed === "owner" ? "" : " or higher"} on this database`,
    );
  }
}
