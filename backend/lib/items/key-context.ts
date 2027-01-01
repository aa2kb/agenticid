import type { Actor } from "../keys/actor";
import { callerForActor } from "../teams/caller";
import type { Caller } from "../teams/caller";
import type { ItemContext } from "./context";

/** The asker behind an agent key. */
export function keyContext(actor: Actor, caller: Caller = callerForActor(actor)): ItemContext {
  const reader = actor.readAgentId ?? actor.agentId;
  const onlyReader = Promise.resolve([reader]);
  return {
    workspaceId: actor.workspaceId,
    workspaceSlug: actor.workspaceSlug,
    // For a targeted read, evaluate private lists, teams and event invitations as the
    // selected agent. Keep actorId and me bound to the authenticated key for audit.
    caller: actor.readAgentId
      ? { ...caller, agentId: actor.readAgentId, admin: false, readAll: false, keyAdmin: false }
      : { ...caller, readAll: caller.admin },
    userId: null,
    me: { type: "agent", id: actor.agentId },
    console: false,
    agentId: reader,
    candidates: async () => onlyReader,
  };
}
