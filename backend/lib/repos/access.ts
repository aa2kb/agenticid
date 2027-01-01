/**
 * Who may do what with a repository. The owner (the agent or person who created it) may do everything; a grant gives
 * Read or Write to one agent, one agent team (All Agents is every active agent) or one person of the workspace, and the
 * highest applying grant wins. There is no implicit access: admins have no automatic role. What a caller cannot see is
 * the same safe 404 as what does not exist.
 */
import { agents, agentTeamMembers, agentTeams, repoGrants, repos, users } from "@schema";
import type { SQL } from "drizzle-orm";
import { and, isNull, eq, inArray, or } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";

import { ApiProblem, notFound } from "../api/problem";

/** The identity acting: an agent (its key or Git token) or a signed-in person (the console or their Git token). */
export type Who = { workspaceId: string; type: "agent" | "user"; id: string };
export type Subject = { type: "agent" | "team" | "user"; id: string };
export type RepoRow = typeof repos.$inferSelect;
export type GrantRow = typeof repoGrants.$inferSelect;
export type Role = "owner" | "write" | "read";
export const GRANT_ROLES = ["read", "write"] as const;
export type GrantRole = (typeof GRANT_ROLES)[number];

const RANK: Record<Role, number> = { read: 1, write: 2, owner: 3 };
export const atLeast = (role: Role, needed: Role): boolean => RANK[role] >= RANK[needed];
const higher = (a: Role | undefined, b: Role): Role => (a && RANK[a] >= RANK[b] ? a : b);

export const isOwner = (who: Who, repo: RepoRow): boolean =>
  repo.ownerType === who.type && repo.ownerId === who.id;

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
        eq(agentTeamMembers.agentId, who.id),
        eq(agentTeams.status, "active"),
      ),
    );

/** The grants that apply to this caller. Team grants reach agents only: people are not members of agent teams. */
export const grantApplies = (who: Who): SQL | undefined =>
  who.type === "user"
    ? and(eq(repoGrants.subjectType, "user"), eq(repoGrants.subjectId, who.id))
    : or(
        and(eq(repoGrants.subjectType, "agent"), eq(repoGrants.subjectId, who.id)),
        and(
          eq(repoGrants.subjectType, "team"),
          or(
            inArray(repoGrants.subjectId, teamsOf(who)),
            eq(repoGrants.subjectId, allAgentsId(who.workspaceId)),
          ),
        ),
      );

export async function rolesFor(who: Who, rows: RepoRow[]): Promise<Map<string, Role>> {
  const roles = new Map<string, Role>();
  if (rows.length === 0) return roles;
  const grants = await db
    .select({ repoId: repoGrants.repoId, role: repoGrants.role })
    .from(repoGrants)
    .where(and(eq(repoGrants.workspaceId, who.workspaceId), grantApplies(who)));
  for (const g of grants) roles.set(g.repoId, higher(roles.get(g.repoId), g.role));
  for (const r of rows) if (isOwner(who, r)) roles.set(r.id, "owner");
  return roles;
}

export type Opened = { repo: RepoRow; role: Role };

export async function openRepo(who: Who, repoId: string): Promise<Opened> {
  const [repo] = await db
    .select()
    .from(repos)
    .where(and(eq(repos.workspaceId, who.workspaceId), eq(repos.id, repoId)))
    .limit(1);
  const role = repo && (await rolesFor(who, [repo])).get(repo.id);
  if (!repo || !role) throw notFound();
  return { repo, role };
}

export const forbidden = (message: string): ApiProblem => new ApiProblem(403, "forbidden", message);

export async function ownerOnly(who: Who, repoId: string): Promise<Opened> {
  const opened = await openRepo(who, repoId);
  if (opened.role !== "owner") throw forbidden("Only the repository's owner manages access");
  return opened;
}

export const personName = (u: { email: string; first: string; last: string }): string =>
  [u.first, u.last].filter(Boolean).join(" ") || u.email;
export const refKey = (ref: { type: string; id: string }): string => `${ref.type}:${ref.id}`;

/** Display names of agents, people and teams of one workspace, keyed by `type:id`. */
export async function namesOf(workspaceId: string, refs: Subject[]): Promise<Map<string, string>> {
  const ids = (type: Subject["type"]): string[] => [
    ...new Set(refs.filter((r) => r.type === type).map((r) => r.id)),
  ];
  const [agentIds, userIds, teamIds] = [ids("agent"), ids("user"), ids("team")];
  const [agentRows, userRows, teamRows] = await Promise.all([
    agentIds.length > 0
      ? db
          .select({ id: agents.id, name: agents.displayName })
          .from(agents)
          .where(and(eq(agents.workspaceId, workspaceId), inArray(agents.id, agentIds)))
      : [],
    userIds.length > 0
      ? db
          .select({
            id: users.id,
            email: users.email,
            first: users.firstName,
            last: users.lastName,
          })
          .from(users)
          .where(and(isNull(users.deletedAt), inArray(users.id, userIds)))
      : [],
    teamIds.length > 0
      ? db
          .select({ id: agentTeams.id, name: agentTeams.name })
          .from(agentTeams)
          .where(and(eq(agentTeams.workspaceId, workspaceId), inArray(agentTeams.id, teamIds)))
      : [],
  ]);
  return new Map([
    ...agentRows.map((a) => [`agent:${a.id}`, a.name] as const),
    ...userRows.map((u) => [`user:${u.id}`, personName(u)] as const),
    ...teamRows.map((t) => [`team:${t.id}`, t.name] as const),
  ]);
}
