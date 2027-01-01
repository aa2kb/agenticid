import type { Who } from "../model";

type Context = {
  var: { actor: { workspaceId: string; readAgentId?: string; agentId: string; userId?: string } };
};

/** Who is asking: an agent with its key, or (the console sets no agent) the signed-in person. */
export function requester(c: Context): Who {
  const { workspaceId, agentId, readAgentId, userId } = c.var.actor;
  return !agentId && userId
    ? { workspaceId, type: "user", id: userId }
    : { workspaceId, type: "agent", id: readAgentId ?? agentId };
}
