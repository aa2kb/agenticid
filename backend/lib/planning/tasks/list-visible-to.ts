import type { Caller } from "../../teams/caller";
import { reachesList } from "./reaches-list";
import type { ListRow } from "./task-row";
import { teamsOf } from "./teams-of";

/** Which of the lists a caller (agent or operator) may see: its owner, a member of its team, or an operator. */
export async function listVisibleTo(caller: Caller, lists: ListRow[]): Promise<Set<string>> {
  if (caller.admin || caller.readAll) return new Set(lists.map((list) => list.id));
  const { agentId } = caller;
  if (!agentId) return new Set();
  const teams = await teamsOf(caller.workspaceId, agentId);
  const visible = lists.filter((list) => reachesList(list, { agentId, teams }));
  return new Set(visible.map((list) => list.id));
}
