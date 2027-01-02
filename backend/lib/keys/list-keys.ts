import { getAgentByRef } from "../agents/get-agent-by-ref";
import type { Actor } from "./actor";
import { inventory } from "./inventory";
import type { OwnedKey } from "./inventory";
import { requireAdmin } from "./require-admin";

/** Whose keys were asked for; undefined for the whole workspace, which is what an Admin gets without a choice. */
async function chosenAgent(actor: Actor, ref: string | undefined): Promise<string | undefined> {
  if (ref) {
    const agent = await getAgentByRef(actor, ref);
    return agent.id;
  }
  return actor.role === "admin" ? undefined : actor.agentId;
}

/** The caller's own keys; an Admin may also list another agent's, or every key of the workspace. */
export async function listKeys(actor: Actor, ref?: string): Promise<OwnedKey[]> {
  const agentId = await chosenAgent(actor, ref);
  if (agentId !== actor.agentId) requireAdmin(actor);
  return inventory(actor.workspaceId, agentId);
}
