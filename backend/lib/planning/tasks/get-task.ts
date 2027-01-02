import { notFound } from "../../api/not-found";
import type { Caller } from "../../teams/caller";
import { resolveSubject } from "../access";
import type { Target } from "../target";
import { describeTasks } from "./describe-tasks";
import type { Task } from "./describe-tasks";
import { openTask } from "./open-task";

/** One task of a list the agent may open. */
export async function getTask(caller: Caller, { id, agent }: Target): Promise<Task> {
  const subject = await resolveSubject(caller, agent, "read");
  const { workspaceId } = caller;
  const { task, list, teams } = await openTask(workspaceId, { agentId: subject.id, taskId: id });
  const [described] = await describeTasks(workspaceId, [task], { lists: [list], teams });
  if (!described) throw notFound();
  return described;
}
