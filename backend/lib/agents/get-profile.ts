import type { Caller } from "../teams/caller";
import { ACTIVITY_TYPES } from "./activity/activity-event";
import type { ActivityEvent, ActivityType } from "./activity/activity-event";
import { canViewEmail } from "./activity/can-view-email";
import { collectActivity } from "./activity/collect-activity";
import { agentTeamsFor } from "./agent-teams-for";
import type { AgentTeamRef } from "./agent-teams-for";
import { canEditAvatar } from "./can-edit-avatar";
import { getAgentByRef } from "./get-agent-by-ref";
import type { ApiAgent } from "./to-api-agent";

/** How many events of each kind the viewer may see. */
type ActivityCounts = {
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

/** An agent's profile page as data: who it is, its teams, and how much activity there is to show. */
export type Profile = {
  agent: ApiAgent | Omit<ApiAgent, "manager" | "canCreateTeams">;
  teams: AgentTeamRef[];
  counts: ActivityCounts;
  can: { editAvatar: boolean; viewEmail: boolean };
};

function countActivity(events: ActivityEvent[]): ActivityCounts {
  const count = (type: ActivityType): number =>
    events.filter((event) => event.type === type).length;
  return {
    all: events.length,
    email: count("email"),
    files: count("file"),
    teams: count("team"),
    calendar: count("calendar"),
    tasks: count("tasks"),
    databases: count("database"),
    repositories: count("repo"),
    comments: count("comment"),
    searches: count("search"),
    keys: count("keys"),
    profile: count("profile"),
  };
}

/** The agent as the viewer may see it: only admins learn who is a manager or may create teams. */
function shownAgent(caller: Caller, agent: ApiAgent): Profile["agent"] {
  if (caller.admin) return agent;
  const { manager: _hidden, canCreateTeams: _also, ...rest } = agent;
  return rest;
}

/** The profile of an agent, by id or slug, as far as the caller may see it. */
export async function getProfile(caller: Caller, ref: string): Promise<Profile> {
  const agent = await getAgentByRef(caller, ref);
  const teams = await agentTeamsFor(caller, [agent]);
  const events = await collectActivity(caller, agent, ACTIVITY_TYPES);
  return {
    agent: shownAgent(caller, agent),
    teams: teams.get(agent.id) ?? [],
    counts: countActivity(events),
    can: { editAvatar: canEditAvatar(caller, agent), viewEmail: canViewEmail(caller, agent) },
  };
}
