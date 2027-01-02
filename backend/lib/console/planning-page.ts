import type { User } from "@schema";

import { ADMIN_ROLE } from "../session-claims";
import type { SessionClaims } from "../session-claims";
import { drivePage } from "./drive-page";
import type { ActingAgentPage } from "./drive-page";

type PlanningQuery = {
  agent?: string | undefined;
  tasks?: string | undefined;
  list?: string | undefined;
  task?: string | undefined;
};
type PlanningPage = ActingAgentPage & {
  canWrite: boolean;
  deadlines: boolean;
  list: string | null;
  task: string | null;
};

/**
 * Calendar and Tasks: whose they are (the agent named in ?agent=, else the first); the data loads from /api/calendar and
 * /api/tasks. `tasks=1` opens the calendar with task deadlines on; `list` and `task` open a task list and a task.
 */
export async function planningPage(
  user: User,
  { orgId, orgRole }: Pick<SessionClaims, "orgId" | "orgRole">,
  query: PlanningQuery,
): Promise<PlanningPage> {
  const base = await drivePage(user, orgId, query);
  // Admins change calendars and tasks; other members read (the API checks again).
  return {
    ...base,
    canWrite: orgRole === ADMIN_ROLE,
    deadlines: query.tasks === "1",
    list: query.list ?? null,
    task: query.task ?? null,
  };
}
