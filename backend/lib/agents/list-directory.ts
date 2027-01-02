/**
 * The directory as a caller may see it. Every key reads every agent of its workspace. Search, team filter and paging
 * apply here, so the API, the CLI and the console list agents the same way.
 */
import { agentTeamMembers } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Actor } from "../keys/actor";
import { callerForActor } from "../teams/caller";
import type { Caller } from "../teams/caller";
import { openTeam } from "../teams/open-team";
import { pageOf } from "../teams/page-of";
import { agentTeamsFor } from "./agent-teams-for";
import { forViewer } from "./for-viewer";
import type { AgentEntry, DirectoryAgent } from "./for-viewer";
import { listAgents } from "./list-agents";
import type { ApiAgent } from "./to-api-agent";

export type DirectoryQuery = {
  q?: string | undefined;
  teamId?: string | undefined;
  status?: "active" | "suspended" | "deactivated" | "all" | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};

type DirectoryPage = {
  agents: (DirectoryAgent | AgentEntry)[];
  next: string | null;
  total: number;
};

const PAGE_SIZE = 100;

/** The agents of one team the caller may see. All Agents membership is effective: every active agent. */
async function inTeam(caller: Caller, teamId: string, list: ApiAgent[]): Promise<ApiAgent[]> {
  const { team } = await openTeam(caller, teamId);
  if (team.kind === "all_agents") return list.filter((agent) => agent.status === "active");
  const members = await db
    .select({ id: agentTeamMembers.agentId })
    .from(agentTeamMembers)
    .where(
      and(
        eq(agentTeamMembers.workspaceId, caller.workspaceId),
        eq(agentTeamMembers.teamId, team.id),
      ),
    );
  const ids = new Set(members.map((member) => member.id));
  return list.filter((agent) => ids.has(agent.id));
}

/** The agents whose name, slug, title or team contains the text. */
function matching(list: ApiAgent[], search: string | undefined): ApiAgent[] {
  const text = search?.trim().toLowerCase();
  if (!text) return list;
  return list.filter(({ displayName, slug, title, team }) =>
    [displayName.toLowerCase(), slug, title.toLowerCase(), team.toLowerCase()].some((field) =>
      field.includes(text),
    ),
  );
}

/** A page of the directory, with the teams of each agent the caller may see. */
export async function listDirectory(
  actor: Actor,
  query: DirectoryQuery = {},
): Promise<DirectoryPage> {
  const { status, teamId } = query;
  const caller = callerForActor(actor);
  const everyone = await listAgents(actor);
  const listed =
    status && status !== "all" ? everyone.filter((agent) => agent.status === status) : everyone;
  const found = matching(teamId ? await inTeam(caller, teamId, listed) : listed, query.q);
  const { items, next } = pageOf(found, query, PAGE_SIZE);
  const teams = await agentTeamsFor(caller, items);
  return {
    agents: items.map((agent) => forViewer(actor, { ...agent, teams: teams.get(agent.id) ?? [] })),
    next,
    total: found.length,
  };
}
