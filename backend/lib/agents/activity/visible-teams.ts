import { allAgentsId } from "@/lib/teams/rules";

import type { Caller } from "../../teams/caller";
import { membershipsOf } from "../../teams/memberships-of";

/** Whether the caller sees a team: All Agents and the teams they are in, or every team for admins and console members. */
export async function visibleTeams(caller: Caller): Promise<(teamId: string) => boolean> {
  if (caller.admin || caller.readAll) return () => true;
  const memberships = await membershipsOf(caller);
  const ids = new Set([
    allAgentsId(caller.workspaceId),
    ...memberships.map(({ teamId }) => teamId),
  ]);
  return (teamId) => ids.has(teamId);
}
