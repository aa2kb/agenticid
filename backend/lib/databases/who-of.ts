import type { Actor } from "../keys/actor";
import type { Who } from "./access";

/** Who a request acts for: the agent of its key, or the agent it asks to read for. */
export const whoOf = ({ agentId, readAgentId, userId, workspaceId }: Actor): Who => ({
  workspaceId,
  agentId: readAgentId ?? agentId,
  ...(userId ? { userId } : {}),
});
