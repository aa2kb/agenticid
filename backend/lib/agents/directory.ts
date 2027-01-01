/**
 * The directory as a caller may see it. Every key reads every agent of its workspace; only managers learn who holds
 * `agents:write` or may create teams (ruling: docs/agent-api.md). Search, team filter and paging apply here, so the
 * API, the CLI and the console list agents the same way. All Agents membership is effective: every active agent.
 */
import { agentTeamMembers, agentTeams } from "@schema";
import { and, eq, inArray } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { db } from "@/server/database";

import { isManager } from "../keys/access";
import type { Actor } from "../keys/actor";
import { callerForActor } from "../teams/caller";
import type { Caller } from "../teams/caller";
import { ensureAllAgents } from "../teams/ensure-all-agents";
import { openTeam } from "../teams/open-team";
import { pageOf } from "../teams/page-of";
import { getAgent, listAgents } from "./read";
import type { ApiAgent } from "./read";

export type AgentTeamRef = {
  id: string;
  name: string;
  kind: "custom" | "all_agents";
  role: "owner" | "manager" | "member";
  automatic: boolean;
  status: "active" | "archived";
};
export type AgentEntry = Omit<ApiAgent, "manager" | "canCreateTeams"> & { teams: AgentTeamRef[] };
export type DirectoryAgent = ApiAgent & { teams: AgentTeamRef[] };
export type DirectoryQuery = {
  q?: string | undefined;
  teamId?: string | undefined;
  status?: "active" | "suspended" | "deactivated" | "all" | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};

const forViewer = (
  actor: Actor,
  agent: ApiAgent & { teams: AgentTeamRef[] },
): DirectoryAgent | AgentEntry => {
  if (isManager(actor)) return agent;
  const { manager: _hidden, canCreateTeams: _also, ...entry } = agent;
  return entry;
};

/** The teams of each agent the caller may see: All Agents (active agents), and custom teams the caller is in or administers. */
async function teamsFor(caller: Caller, list: ApiAgent[]): Promise<Map<string, AgentTeamRef[]>> {
  await ensureAllAgents(caller.workspaceId);
  const ids = list.map((a) => a.id);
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
  const rows =
    ids.length > 0
      ? await db
          .select({
            agentId: agentTeamMembers.agentId,
            teamId: agentTeams.id,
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
              inArray(agentTeamMembers.agentId, ids),
            ),
          )
      : [];
  const mine = new Set(
    caller.agentId
      ? (
          await db
            .select({ id: agentTeamMembers.teamId })
            .from(agentTeamMembers)
            .where(
              and(
                eq(agentTeamMembers.workspaceId, caller.workspaceId),
                eq(agentTeamMembers.agentId, caller.agentId),
              ),
            )
        ).map((m) => m.id)
      : [],
  );
  const out = new Map<string, AgentTeamRef[]>();
  for (const agent of list) {
    const teams: AgentTeamRef[] = [];
    if (all && agent.status === "active") {
      teams.push({
        id: all.id,
        name: all.name,
        kind: all.kind,
        role: "member",
        automatic: true,
        status: all.status,
      });
    }
    for (const r of rows.filter((x) => x.agentId === agent.id)) {
      if (caller.admin || caller.readAll || mine.has(r.teamId)) {
        teams.push({
          id: r.teamId,
          name: r.name,
          kind: r.kind,
          role: r.role,
          automatic: false,
          status: r.status,
        });
      }
    }
    out.set(agent.id, teams);
  }
  return out;
}

export async function listDirectory(actor: Actor, query: DirectoryQuery = {}) {
  const caller = callerForActor(actor);
  let list = await listAgents(actor);
  if (query.status && query.status !== "all") list = list.filter((a) => a.status === query.status);
  if (query.teamId) {
    const { team } = await openTeam(caller, query.teamId);
    if (team.kind === "all_agents") list = list.filter((a) => a.status === "active");
    else {
      const members = await db
        .select({ id: agentTeamMembers.agentId })
        .from(agentTeamMembers)
        .where(
          and(
            eq(agentTeamMembers.workspaceId, actor.workspaceId),
            eq(agentTeamMembers.teamId, team.id),
          ),
        );
      const ids = new Set(members.map((m) => m.id));
      list = list.filter((a) => ids.has(a.id));
    }
  }
  const q = query.q?.trim().toLowerCase();
  if (q) {
    list = list.filter(
      (a) =>
        a.displayName.toLowerCase().includes(q) ||
        a.slug.includes(q) ||
        a.title.toLowerCase().includes(q) ||
        a.team.toLowerCase().includes(q),
    );
  }
  const { items, next } = pageOf(list, query, 100);
  const teams = await teamsFor(caller, items);
  return {
    agents: items.map((a) => forViewer(actor, { ...a, teams: teams.get(a.id) ?? [] })),
    next,
    total: list.length,
  };
}

export async function getDirectoryAgent(
  actor: Actor,
  agentId: string,
): Promise<AgentEntry | DirectoryAgent> {
  const agent = await getAgent(actor, agentId);
  const teams = await teamsFor(callerForActor(actor), [agent]);
  return forViewer(actor, { ...agent, teams: teams.get(agent.id) ?? [] });
}
