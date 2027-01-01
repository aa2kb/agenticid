import { agentsById } from "../../teams/agents-by-id";
import type { AgentLite } from "../../teams/agents-by-id";
import { agentRef } from "../agent-ref";
import type { AgentRef } from "../agent-ref";
import type { ListRow, TaskRow } from "./task-row";
import type { TeamPlaces } from "./teams-of";

/** A task as the API shows it. */
export type Task = {
  id: string;
  list: {
    id: string;
    name: string;
    access: "personal" | "shared";
    team: { id: string; name: string } | null;
  };
  title: string;
  notes: string;
  assignee: AgentRef | null;
  dueDate: string | null;
  status: TaskRow["status"];
  priority: TaskRow["priority"];
  done: boolean;
  createdBy: AgentRef | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};
type Places = { lists: readonly ListRow[]; teams: TeamPlaces };

const describeList = (list: ListRow, teams: TeamPlaces): Task["list"] => ({
  id: list.id,
  name: list.name,
  access: list.teamId ? "shared" : "personal",
  team: list.teamId ? { id: list.teamId, name: teams.get(list.teamId)?.name ?? "" } : null,
});

const describeTask = (
  task: TaskRow,
  list: Task["list"],
  people: ReadonlyMap<string, AgentLite>,
): Task => ({
  id: task.id,
  list,
  title: task.title,
  notes: task.notes,
  assignee: agentRef(people, task.assigneeAgentId),
  dueDate: task.dueDate,
  status: task.status,
  priority: task.priority,
  done: task.status === "done",
  createdBy: agentRef(people, task.createdByAgentId),
  createdAt: task.createdAt.toISOString(),
  updatedAt: task.updatedAt.toISOString(),
  completedAt: task.completedAt?.toISOString() ?? null,
});

/** The tasks as the API shows them; `lists` holds the lists they were loaded from. */
export async function describeTasks(
  workspaceId: string,
  tasks: TaskRow[],
  { lists, teams }: Places,
): Promise<Task[]> {
  const people = await agentsById(
    workspaceId,
    tasks.flatMap((task) => [task.assigneeAgentId ?? "", task.createdByAgentId]),
  );
  const shown = new Map(lists.map((list) => [list.id, describeList(list, teams)]));
  return tasks.flatMap((task) => {
    const list = shown.get(task.listId);
    return list ? [describeTask(task, list, people)] : [];
  });
}
