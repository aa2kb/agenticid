import type { Caller } from "../../teams/caller";
import { resolveSubject } from "../access";
import { teamsOf } from "./teams-of";
import type { TeamPlace } from "./teams-of";

type ShareTarget = { id: string; name: string; default: boolean };

/** All Agents first, then by name. */
function byKindAndName(left: TeamPlace, right: TeamPlace): number {
  if (left.kind === right.kind) return left.name.localeCompare(right.name);
  return left.kind === "all_agents" ? -1 : 1;
}

/** The teams the agent may share a new list with. */
export async function listShareTargets(
  caller: Caller,
  query: { agent?: string | undefined },
): Promise<{ teams: ShareTarget[] }> {
  const subject = await resolveSubject(caller, query.agent, "read");
  const places = await teamsOf(caller.workspaceId, subject.id);
  const sorted = [...places.values()].toSorted(byKindAndName);
  return {
    teams: sorted.map(({ id, name, kind }) => ({ id, name, default: kind === "all_agents" })),
  };
}
