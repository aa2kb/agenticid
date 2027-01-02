import type { Caller } from "../../teams/caller";

/** The agent itself, workspace admins and the console's members (they can already read every inbox). */
export function canViewEmail(caller: Caller, agent: { id: string }): boolean {
  if (caller.agentId === agent.id) return true;
  return caller.actorType === "member" ? caller.readAll : caller.keyAdmin === true;
}
