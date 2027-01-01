import type { Caller } from "./caller";
import { openTeam } from "./open-team";
import type { OpenTeam } from "./open-team";
import { teamError } from "./team-error";

/** A team somebody can change, for those who may see it; All Agents is refused, whoever asks. */
export async function openCustomTeam(caller: Caller, teamId: string): Promise<OpenTeam> {
  const opened = await openTeam(caller, teamId);
  if (opened.team.kind === "all_agents") throw teamError.automatic();
  return opened;
}
