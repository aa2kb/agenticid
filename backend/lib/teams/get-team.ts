import { notFound } from "../api/not-found";
import type { Caller } from "./caller";
import { describeTeams } from "./describe-teams";
import { openTeam } from "./open-team";
import type { TeamInfo } from "./team-info";

/** One team as the caller sees it; 404 when it does not exist or they may not see it. */
export async function getTeam(caller: Caller, teamId: string): Promise<TeamInfo> {
  const { team } = await openTeam(caller, teamId);
  const [described] = await describeTeams(caller, [team]);
  if (!described) throw notFound();
  return described;
}
