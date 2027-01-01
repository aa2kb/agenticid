import type { Caller } from "../teams/caller";
import type { ItemContext } from "./context";

/** The same questions for an activity viewer: the agent or person that is looking at a profile, with no extra agents to try. */
export function viewerContext(caller: Caller): ItemContext {
  const onlyAgent = Promise.resolve(caller.agentId ? [caller.agentId] : []);
  return {
    workspaceId: caller.workspaceId,
    workspaceSlug: "",
    caller,
    userId: caller.actorType === "member" ? caller.actorId : null,
    me: { type: caller.actorType, id: caller.actorId },
    console: caller.actorType === "member",
    agentId: caller.agentId,
    candidates: async () => onlyAgent,
  };
}
