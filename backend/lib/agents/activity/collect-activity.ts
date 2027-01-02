/**
 * An agent's activity: received and sent email, files it created or edited, its repositories, team actions, profile changes.
 * Every event comes from a record the product already keeps; nothing is stored twice. What a viewer sees, and what is
 * counted, follow the same rules:
 *
 * - Email: the agent itself, and workspace admins and the console's members (they can already read every inbox).
 * - Files: private files to the owner and an explicit Admin agent; a Shared Drive's files to agents with a role on it and to
 *   admins and console members (names and times only, never a link they cannot follow).
 * - Team actions: only for teams the viewer can see (a member, All Agents, or an admin).
 * - Calendar: the agent itself and operators. Tasks: whoever may open the task's list (see planning/activity.ts).
 * - Comments: those on items the viewer can open now (see items/activity.ts).
 * - Profile changes: anyone in the workspace who can see the agent.
 */
import { databaseActivity } from "../../databases/activity";
import { commentEvents } from "../../items/activity";
import { planningActivity } from "../../planning/activity";
import { repoProfileActivity } from "../../repos/profile-activity";
import type { Caller } from "../../teams/caller";
import type { ApiAgent } from "../to-api-agent";
import { accessEvents } from "./access-events";
import type { ActivityEvent, ActivityType } from "./activity-event";
import { agentSearchEvents } from "./agent-search-events";
import { emailEvents } from "./email-events";
import { fileEvents } from "./file-events";
import { profileEvents } from "./profile-events";
import { teamActionEvents } from "./team-action-events";

/** Calendar and tasks share one list of actions, so they are read together. */
const PLANNING = ["calendar", "tasks"] as const;
type PlanningType = (typeof PLANNING)[number];
type Collector = (caller: Caller, agent: ApiAgent) => Promise<ActivityEvent[]>;

const COLLECTORS: Readonly<Record<Exclude<ActivityType, PlanningType>, Collector>> = {
  email: emailEvents,
  file: fileEvents,
  team: teamActionEvents,
  database: databaseActivity,
  repo: repoProfileActivity,
  comment: commentEvents,
  search: agentSearchEvents,
  keys: accessEvents,
  profile: profileEvents,
};

const descending = (left: string, right: string): number => (left < right ? 1 : -1);
const byNewest = (left: ActivityEvent, right: ActivityEvent): number =>
  left.at === right.at ? descending(left.id, right.id) : descending(left.at, right.at);

/** Every event of these types the viewer may see, newest first. The lists per type are capped; counts use the same lists. */
export async function collectActivity(
  caller: Caller,
  agent: ApiAgent,
  types: readonly ActivityType[],
): Promise<ActivityEvent[]> {
  const planning = PLANNING.filter((type) => types.includes(type));
  const parts = await Promise.all([
    planningActivity(caller, agent, planning),
    ...types.flatMap((type) =>
      type === "calendar" || type === "tasks" ? [] : [COLLECTORS[type](caller, agent)],
    ),
  ]);
  return parts.flat().toSorted(byNewest);
}
