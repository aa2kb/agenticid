import type { Actor } from "../keys/actor";
import { selectAgents } from "./select-agents";
import { toApiAgent } from "./to-api-agent";
import type { ApiAgent } from "./to-api-agent";

/** Every agent of the caller's workspace, by slug. */
export async function listAgents(actor: Actor): Promise<ApiAgent[]> {
  const rows = await selectAgents(actor.workspaceId);
  return rows.map((row) => toApiAgent(row));
}
