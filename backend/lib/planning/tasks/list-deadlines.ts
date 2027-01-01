import type { Caller } from "../../teams/caller";
import { resolveSubject } from "../access";
import type { AgentRef } from "../agent-ref";
import { checkDays } from "../check-days";
import { subjectRef } from "../subject-ref";
import { dueWithin } from "./due-within";
import { listsOf } from "./lists-of";
import { PRIORITY_RANK } from "./priority-rank";
import type { ListRow, TaskRow } from "./task-row";
import { tasksIn } from "./tasks-in";

type Deadline = {
  taskId: string;
  title: string;
  date: string;
  status: TaskRow["status"];
  priority: TaskRow["priority"];
  list: { id: string; name: string };
};
type Range = { from?: string | undefined; to?: string | undefined };

const byDate = (left: Deadline, right: Deadline): number =>
  left.date.localeCompare(right.date) ||
  PRIORITY_RANK[right.priority] - PRIORITY_RANK[left.priority] ||
  left.taskId.localeCompare(right.taskId);

/** Nothing for a task that is done or has no due date. */
function deadlineOf(task: TaskRow, lists: ReadonlyMap<string, ListRow>): Deadline[] {
  const { id: taskId, title, dueDate: date, status, priority } = task;
  const list = lists.get(task.listId);
  if (!date || !list || status === "done") return [];
  return [{ taskId, title, date, status, priority, list: { id: list.id, name: list.name } }];
}

/** Open tasks assigned to the agent that have a due date in the range, from the lists it may open: the calendar's task-deadline overlay. */
export async function listDeadlines(
  caller: Caller,
  { agent, from, to }: Range & { agent?: string | undefined },
): Promise<{ agent: AgentRef; deadlines: Deadline[] }> {
  const subject = await resolveSubject(caller, agent, "read");
  checkDays({ from, to });
  const { lists } = await listsOf(caller.workspaceId, subject.id);
  const assigned = await tasksIn(caller.workspaceId, lists, subject.id);
  const byId = new Map(lists.map((list) => [list.id, list]));
  const deadlines = assigned
    .filter((task) => dueWithin(task.dueDate, { from, to }))
    .flatMap((task) => deadlineOf(task, byId))
    .toSorted(byDate);
  return { agent: subjectRef(subject), deadlines };
}
