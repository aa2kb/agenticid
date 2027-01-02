import { ApiProblemError } from "../../api/problem";
import { leadsList } from "./leads-list";
import type { OpenList } from "./open-list";

/** 403 unless the agent may rename and delete the list. */
export function requireLead({ list, teams }: OpenList, agentId: string): void {
  if (leadsList(list, { agentId, teams })) return;
  throw new ApiProblemError(
    403,
    "forbidden",
    list.teamId
      ? "Only the list's creator or the team's owner or managers can do this"
      : "Only the list's owner can do this",
  );
}
