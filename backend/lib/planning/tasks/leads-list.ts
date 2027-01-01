import type { ListRow } from "./task-row";
import type { TeamPlaces } from "./teams-of";

type Person = { agentId: string; teams: TeamPlaces };

/** Whether an agent may rename and delete a list: who created it, and for a shared list the team's owner and managers. */
export function leadsList(list: ListRow, { agentId, teams }: Person): boolean {
  if (list.ownerAgentId === agentId) return true;
  const role = teams.get(list.teamId ?? "")?.role;
  return role === "owner" || role === "manager";
}
