/** Team rosters and membership changes: roles, removal and leaving. Joining happens by invitation (invitations.ts) or when an admin creates the agent. */
import { agents, agentTeamMembers } from "@schema";
import { and, asc, eq, ne } from "void/db";

import type { Avatar } from "@/lib/agent/avatar";
import { ASSIGNABLE_ROLES, TEAM_ROLES } from "@/lib/teams/rules";
import type { TeamRole } from "@/lib/teams/rules";
import { db } from "@/server/database";

import { ApiProblem } from "../api/problem";
import type { Caller } from "./caller";
import {
  agentsById,
  changeable,
  forbid,
  memberRow,
  openTeam,
  page,
  recordTeam,
  teamError,
  runBatch,
} from "./model";

export type MemberInfo = {
  agentId: string;
  slug: string;
  name: string;
  title: string;
  status: "active" | "suspended" | "deactivated";
  role: TeamRole;
  /** True for All Agents: membership follows the agent's status, nobody edits it. */
  automatic: boolean;
  joinedAt: string;
  avatar: Avatar;
};

const RANK: Record<TeamRole, number> = { owner: 0, manager: 1, member: 2 };

type AgentRow = typeof agents.$inferSelect;
const avatarOf = (a: AgentRow): Avatar => ({
  shape: a.avatarShape as Avatar["shape"],
  eyes: a.avatarEyes as Avatar["eyes"],
  color: a.avatarColor as Avatar["color"],
});

/** Every member of a team, in roster order (owner, managers, members; All Agents by name). */
async function roster(
  workspaceId: string,
  team: { id: string; kind: string },
): Promise<MemberInfo[]> {
  if (team.kind === "all_agents") {
    const active = await db
      .select()
      .from(agents)
      .where(and(eq(agents.workspaceId, workspaceId), eq(agents.status, "active")))
      .orderBy(asc(agents.displayName));
    return active.map((a) => ({
      agentId: a.id,
      slug: a.slug,
      name: a.displayName,
      title: a.title,
      status: a.status,
      role: "member",
      automatic: true,
      joinedAt: a.createdAt.toISOString(),
      avatar: avatarOf(a),
    }));
  }
  const stored = await db
    .select({ m: agentTeamMembers, a: agents })
    .from(agentTeamMembers)
    .innerJoin(
      agents,
      and(
        eq(agents.workspaceId, agentTeamMembers.workspaceId),
        eq(agents.id, agentTeamMembers.agentId),
      ),
    )
    .where(
      and(eq(agentTeamMembers.workspaceId, workspaceId), eq(agentTeamMembers.teamId, team.id)),
    );
  return stored
    .map(({ m, a }): MemberInfo => ({
      agentId: a.id,
      slug: a.slug,
      name: a.displayName,
      title: a.title,
      status: a.status,
      role: m.role,
      automatic: false,
      joinedAt: m.createdAt.toISOString(),
      avatar: avatarOf(a),
    }))
    .sort((x, y) => RANK[x.role] - RANK[y.role] || x.name.localeCompare(y.name));
}

export async function listMembers(
  caller: Caller,
  teamId: string,
  query: { q?: string | undefined; cursor?: string | undefined; limit?: number | undefined },
): Promise<{ members: MemberInfo[]; next: string | null; total: number }> {
  const { team } = await openTeam(caller, teamId);
  const q = query.q?.trim().toLowerCase();
  const rows = await roster(caller.workspaceId, team);
  const kept = q
    ? rows.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.slug.includes(q) ||
          r.title.toLowerCase().includes(q),
      )
    : rows;
  const { items, next } = page(kept, query.cursor, query.limit);
  return { members: items, next, total: kept.length };
}

/** A role other than Owner. Ownership moves only by transfer. */
export function assignableRole(role: string): Exclude<TeamRole, "owner"> {
  if (role === "owner") {
    throw new ApiProblem(
      400,
      "invalid_role",
      "Ownership moves only by transfer. Roles you can give: manager, member",
    );
  }
  if (!(ASSIGNABLE_ROLES as readonly string[]).includes(role)) {
    throw new ApiProblem(
      400,
      "invalid_role",
      `Unknown role. Roles: ${TEAM_ROLES.join(", ")} (owner only by transfer)`,
    );
  }
  return role as Exclude<TeamRole, "owner">;
}

/** The Owner (and a workspace admin) changes a member between Manager and Member. */
export async function setMemberRole(
  caller: Caller,
  teamId: string,
  agentId: string,
  rawRole: string,
): Promise<MemberInfo> {
  const role = assignableRole(rawRole);
  const { team, standing } = await openTeam(caller, teamId);
  if (team.kind === "all_agents") throw teamError.automatic();
  forbid(
    standing.admin || standing.role === "owner",
    "Only the owner or a workspace admin can change roles",
  );
  changeable(team);
  const target = await memberRow(caller.workspaceId, teamId, agentId);
  if (!target) throw teamError.notMember();
  if (target.role === "owner") {
    throw new ApiProblem(409, "owner_role_fixed", "The owner's role changes only by transfer");
  }
  if (target.role !== role) {
    const at = new Date();
    await runBatch([
      db
        .update(agentTeamMembers)
        .set({ role })
        .where(
          and(
            eq(agentTeamMembers.teamId, teamId),
            eq(agentTeamMembers.agentId, agentId),
            eq(agentTeamMembers.role, target.role),
          ),
        ),
      ...recordTeam(caller, teamId, "member_role_changed", {
        subjectAgentId: agentId,
        detail: { from: target.role, to: role },
        at,
      }),
    ]);
  }
  return (await roster(caller.workspaceId, team)).find((m) => m.agentId === agentId) as MemberInfo;
}

/** The Owner removes anyone but themselves; a Manager removes Members only. The Owner is never removed: transfer first. */
export async function removeMember(caller: Caller, teamId: string, agentId: string): Promise<void> {
  const { team, standing } = await openTeam(caller, teamId);
  if (team.kind === "all_agents") throw teamError.automatic();
  forbid(
    standing.admin || standing.role === "owner" || standing.role === "manager",
    "Only the owner, a manager or a workspace admin can remove members",
  );
  changeable(team);
  const target = await memberRow(caller.workspaceId, teamId, agentId);
  if (!target) throw teamError.notMember();
  if (target.role === "owner") {
    throw new ApiProblem(
      409,
      "owner_cannot_leave",
      "A team always has an owner. Transfer ownership first",
    );
  }
  if (standing.role === "manager" && !standing.admin) {
    forbid(
      target.role === "member" && agentId !== caller.agentId,
      "A manager can remove members, not managers",
    );
  }
  const at = new Date();
  await runBatch([
    db
      .delete(agentTeamMembers)
      .where(
        and(
          eq(agentTeamMembers.teamId, teamId),
          eq(agentTeamMembers.agentId, agentId),
          standing.admin || standing.role === "owner"
            ? ne(agentTeamMembers.role, "owner")
            : eq(agentTeamMembers.role, "member"),
        ),
      ),
    ...recordTeam(caller, teamId, "member_removed", {
      subjectAgentId: agentId,
      detail: { role: target.role },
      at,
    }),
  ]);
}

/** A Member or Manager leaves. The Owner must transfer the team first. */
export async function leaveTeam(caller: Caller, teamId: string): Promise<void> {
  const { team } = await openTeam(caller, teamId);
  if (team.kind === "all_agents") throw teamError.automatic();
  if (!caller.agentId) throw new ApiProblem(403, "forbidden", "Only an agent can leave a team");
  changeable(team);
  const mine = await memberRow(caller.workspaceId, teamId, caller.agentId);
  if (!mine) throw teamError.notMember();
  if (mine.role === "owner") {
    throw new ApiProblem(
      409,
      "owner_cannot_leave",
      "A team always has an owner. Transfer ownership first",
    );
  }
  const at = new Date();
  await runBatch([
    db
      .delete(agentTeamMembers)
      .where(
        and(
          eq(agentTeamMembers.teamId, teamId),
          eq(agentTeamMembers.agentId, caller.agentId),
          eq(agentTeamMembers.role, mine.role),
        ),
      ),
    ...recordTeam(caller, teamId, "member_left", {
      subjectAgentId: caller.agentId,
      detail: { role: mine.role },
      at,
    }),
  ]);
}

export { agentsById };
