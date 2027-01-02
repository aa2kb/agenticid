import { agentTeams, teamEvents } from "@schema";
import { and, desc, eq, inArray, or } from "void/db";

import { jsonObject } from "@/lib/json-object";
import { db } from "@/server/database";

import { agentsById } from "../../teams/agents-by-id";
import type { AgentLite } from "../../teams/agents-by-id";
import type { Caller } from "../../teams/caller";
import type { ActivityEvent } from "./activity-event";
import { actorOf } from "./actor-of";
import { MAX_EVENTS } from "./max-events";
import { visibleTeams } from "./visible-teams";

type EventRow = typeof teamEvents.$inferSelect;
type Names = { teams: ReadonlyMap<string, string>; people: ReadonlyMap<string, AgentLite> };

const TITLES: Readonly<Record<string, string>> = {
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

/** The latest team events the agent caused or that were about it. */
async function latestEvents(workspaceId: string, agentId: string): Promise<EventRow[]> {
  const byAgent = and(eq(teamEvents.actorType, "agent"), eq(teamEvents.actorId, agentId));
  const involved = or(byAgent, eq(teamEvents.subjectAgentId, agentId));
  return db
    .select()
    .from(teamEvents)
    .where(and(eq(teamEvents.workspaceId, workspaceId), involved))
    .orderBy(desc(teamEvents.createdAt), desc(teamEvents.id))
    .limit(MAX_EVENTS);
}

async function teamNames(workspaceId: string, rows: EventRow[]): Promise<Map<string, string>> {
  const ids = [...new Set(rows.map(({ teamId }) => teamId))];
  const teams = await db
    .select({ id: agentTeams.id, name: agentTeams.name })
    .from(agentTeams)
    .where(and(eq(agentTeams.workspaceId, workspaceId), inArray(agentTeams.id, ids)));
  return new Map(teams.map(({ id, name }) => [id, name]));
}

function teamEvent(row: EventRow, { teams, people }: Names): ActivityEvent {
  const { teamId, subjectAgentId } = row;
  const subjectName = people.get(subjectAgentId)?.displayName ?? null;
  return {
    id: `team:${row.id}`,
    type: "team",
    action: row.action,
    title: `${TITLES[row.action] ?? row.action}: ${teams.get(teamId) ?? "team"}`,
    at: row.createdAt.toISOString(),
    actor: actorOf(people, row),
    source: `/v1/teams/${teamId}`,
    detail: {
      team: { id: teamId, name: teams.get(teamId) ?? "" },
      subject: subjectAgentId ? { id: subjectAgentId, name: subjectName } : null,
      ...jsonObject(row.detail),
    },
  };
}

/** What an agent did in teams and what was done to it, only for the teams the caller can see. */
export async function teamActionEvents(
  caller: Caller,
  agent: { id: string },
): Promise<ActivityEvent[]> {
  const { workspaceId } = caller;
  const isSeen = await visibleTeams(caller);
  const rows = await latestEvents(workspaceId, agent.id);
  const shown = rows.filter(({ teamId }) => isSeen(teamId));
  if (shown.length === 0) return [];
  const mentioned = shown.flatMap(({ actorId, subjectAgentId }) => [actorId, subjectAgentId]);
  const [teams, people] = await Promise.all([
    teamNames(workspaceId, shown),
    agentsById(workspaceId, mentioned),
  ]);
  return shown.map((row) => teamEvent(row, { teams, people }));
}
