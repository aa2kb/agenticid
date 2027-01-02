import type { Actor } from "../keys/actor";
import { callerForActor } from "../teams/caller";
import { agentTeamsFor } from "./agent-teams-for";
import { forViewer } from "./for-viewer";
import type { AgentEntry, DirectoryAgent } from "./for-viewer";
import { getAgent } from "./get-agent";

/** One agent of the directory, with the teams the caller may see it in. */
export async function getDirectoryAgent(
  actor: Actor,
  agentId: string,
): Promise<AgentEntry | DirectoryAgent> {
  const agent = await getAgent(actor, agentId);
  const teams = await agentTeamsFor(callerForActor(actor), [agent]);
  return forViewer(actor, { ...agent, teams: teams.get(agent.id) ?? [] });
}
