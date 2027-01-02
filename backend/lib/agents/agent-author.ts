import type { Actor } from "../keys/actor";
import type { Author } from "./audit-entry";

/** The calling agent as the author of a change, for the audit log. */
export const agentAuthor = ({ workspaceId, agentId }: Actor): Author => ({
  workspaceId,
  actorType: "agent",
  actorId: agentId,
});
