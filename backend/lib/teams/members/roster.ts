import { agents, agentTeamMembers } from "@schema";
import { and, asc, eq } from "void/db";

import type { TeamRole } from "@/lib/teams/rules";
import { db } from "@/server/database";

import { avatarColumn } from "../../workspace/sharing";
import type { TeamRow } from "../team-row";
import type { MemberInfo } from "./member-info";

const RANK: Record<TeamRole, number> = { owner: 0, manager: 1, member: 2 };
const SHOWN = {
  agentId: agents.id,
  slug: agents.slug,
  name: agents.displayName,
  title: agents.title,
  status: agents.status,
  avatar: avatarColumn,
};

async function everyActiveAgent(workspaceId: string): Promise<MemberInfo[]> {
  const active = await db
    .select({ ...SHOWN, joinedAt: agents.createdAt })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.status, "active")))
    .orderBy(asc(agents.displayName));
  return active.map(({ joinedAt, ...agent }) => ({
    ...agent,
    role: "member",
    automatic: true,
    joinedAt: joinedAt.toISOString(),
  }));
}

const byRoleThenName = (left: MemberInfo, right: MemberInfo): number =>
  RANK[left.role] - RANK[right.role] || left.name.localeCompare(right.name);

/** Every member of a team, in roster order (owner, managers, members; All Agents by name). */
export async function roster({ workspaceId, id, kind }: TeamRow): Promise<MemberInfo[]> {
  if (kind === "all_agents") return everyActiveAgent(workspaceId);
  const stored = await db
    .select({ ...SHOWN, role: agentTeamMembers.role, joinedAt: agentTeamMembers.createdAt })
    .from(agentTeamMembers)
    .innerJoin(
      agents,
      and(
        eq(agents.workspaceId, agentTeamMembers.workspaceId),
        eq(agents.id, agentTeamMembers.agentId),
      ),
    )
    .where(and(eq(agentTeamMembers.workspaceId, workspaceId), eq(agentTeamMembers.teamId, id)));
  return stored
    .map(({ joinedAt, ...member }) => ({
      ...member,
      automatic: false,
      joinedAt: joinedAt.toISOString(),
    }))
    .toSorted(byRoleThenName);
}
