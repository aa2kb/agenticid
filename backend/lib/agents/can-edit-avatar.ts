import type { Caller } from "../teams/caller";

/** An agent changes its own avatar; a workspace admin changes anyone's. */
export const canEditAvatar = (caller: Caller, agent: { id: string }): boolean =>
  caller.agentId === agent.id || caller.admin;
