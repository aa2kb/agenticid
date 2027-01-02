import { ApiProblemError } from "../../api/problem";
import { findAssignee } from "./find-assignee";
import { reachesList } from "./reaches-list";
import type { ListRow } from "./task-row";
import { teamsOf } from "./teams-of";

/** An assignee for a task of a list: null (Unassigned), the owner of a personal list, or an active member of the shared list's team. */
export async function eligibleAssignee(list: ListRow, ref: string | null): Promise<string | null> {
  if (!ref) return null;
  const { workspaceId } = list;
  const agent = await findAssignee(workspaceId, ref);
  if (agent?.status === "active") {
    const teams = await teamsOf(workspaceId, agent.id);
    if (reachesList(list, { agentId: agent.id, teams })) return agent.id;
  }
  throw new ApiProblemError(
    422,
    "invalid_assignee",
    list.teamId
      ? "Assign a shared task to an active member of the list's team, or leave it unassigned"
      : "A personal task can only be assigned to its owner or left unassigned",
  );
}
