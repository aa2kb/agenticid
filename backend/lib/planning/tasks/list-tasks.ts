import { notFound } from "../../api/not-found";
import type { Caller } from "../../teams/caller";
import { pageOf } from "../../teams/page-of";
import type { PageQuery } from "../../teams/page-of";
import { resolveSubject } from "../access";
import type { AgentRef } from "../agent-ref";
import { checkDays } from "../check-days";
import { subjectRef } from "../subject-ref";
import { byUrgency } from "./by-urgency";
import { describeTasks } from "./describe-tasks";
import type { Task } from "./describe-tasks";
import { findAssignee } from "./find-assignee";
import { listsOf } from "./lists-of";
import { matchesFilter } from "./matches-filter";
import type { TaskFilter } from "./matches-filter";
import { tasksIn } from "./tasks-in";

type TaskQuery = PageQuery &
  Omit<TaskFilter, "assigneeId"> & {
    agent?: string | undefined;
    list?: string | undefined;
    /** An agent's id or slug, or `none`. */
    assignee?: string | undefined;
  };
type TaskPage = { agent: AgentRef; tasks: Task[]; next: string | null; total: number };

const PAGE_SIZE = 100;

async function wantedAssignee(
  workspaceId: string,
  ref: string | undefined,
): Promise<string | null | undefined> {
  if (!ref) return undefined;
  if (ref === "none") return null;
  const found = await findAssignee(workspaceId, ref);
  // No task is assigned to an empty id, so an unknown agent finds nothing.
  return found?.id ?? "";
}

/** The tasks of the lists an agent may open, filtered, open and urgent ones first. */
export async function listTasks(caller: Caller, query: TaskQuery): Promise<TaskPage> {
  const subject = await resolveSubject(caller, query.agent, "read");
  const { workspaceId } = caller;
  const { lists, teams } = await listsOf(workspaceId, subject.id);
  const scope = query.list ? lists.filter((list) => list.id === query.list) : lists;
  if (query.list && scope.length === 0) throw notFound();
  checkDays({ dueFrom: query.dueFrom, dueTo: query.dueTo });
  const assigneeId = await wantedAssignee(workspaceId, query.assignee);
  const found = await tasksIn(workspaceId, scope);
  const kept = found
    .filter((task) => matchesFilter(task, { ...query, assigneeId }))
    .toSorted(byUrgency);
  const { items, next } = pageOf(kept, query, PAGE_SIZE);
  return {
    agent: subjectRef(subject),
    tasks: await describeTasks(workspaceId, items, { lists, teams }),
    next,
    total: kept.length,
  };
}
