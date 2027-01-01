import { owners } from "../../workspace/sharing";
import type { Principal } from "../../workspace/sharing";
import type { Subject } from "../access";
import { leadsList } from "./leads-list";
import { taskCounts } from "./task-counts";
import type { TaskCount } from "./task-counts";
import type { ListRow } from "./task-row";
import type { TeamPlaces } from "./teams-of";

/** A task list as the API shows it to one agent. */
export type TaskList = {
  id: string;
  owner: Principal;
  name: string;
  access: "personal" | "shared";
  team: { id: string; name: string; default: boolean } | null;
  openCount: number;
  taskCount: number;
  can: { addTasks: boolean; rename: boolean; delete: boolean };
  createdAt: string;
  updatedAt: string;
};
type Reading = { subject: Subject; teams: TeamPlaces };
type Details = { owner: Principal | undefined; count: TaskCount | undefined };

function describeList(
  list: ListRow,
  { subject, teams }: Reading,
  { owner, count }: Details,
): TaskList {
  // The database only takes an owner that exists and never removes an agent.
  if (!owner) throw new Error(`Task list ${list.id} has no owner`);
  const team = teams.get(list.teamId ?? "");
  const lead = subject.write && leadsList(list, { agentId: subject.id, teams });
  return {
    id: list.id,
    owner,
    name: list.name,
    access: list.teamId ? "shared" : "personal",
    team: team ? { id: team.id, name: team.name, default: team.kind === "all_agents" } : null,
    openCount: count?.open ?? 0,
    taskCount: count?.total ?? 0,
    can: { addTasks: subject.write, rename: lead, delete: lead },
    createdAt: list.createdAt.toISOString(),
    updatedAt: list.updatedAt.toISOString(),
  };
}

/** The lists as the API shows them to one agent. */
export async function describeLists(
  workspaceId: string,
  lists: ListRow[],
  reading: Reading,
): Promise<TaskList[]> {
  const ownerIds = lists.map((list) => list.ownerAgentId);
  const listIds = lists.map((list) => list.id);
  const [people, counts] = await Promise.all([
    owners(workspaceId, ownerIds),
    taskCounts(workspaceId, listIds),
  ]);
  return lists.map((list) =>
    describeList(list, reading, {
      owner: people.get(list.ownerAgentId),
      count: counts.get(list.id),
    }),
  );
}
