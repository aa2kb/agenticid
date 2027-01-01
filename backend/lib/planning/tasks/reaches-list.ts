import type { ListRow } from "./task-row";
import type { TeamPlaces } from "./teams-of";

type Reader = { agentId: string; teams: TeamPlaces };

/** Whether an agent may open a list: its owner for a personal list, any member of the team for a shared one. */
export const reachesList = (list: ListRow, { agentId, teams }: Reader): boolean =>
  list.teamId ? teams.has(list.teamId) : list.ownerAgentId === agentId;
