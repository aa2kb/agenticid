import type { AgentInput } from "../api/schemas";
import type { Actor } from "../keys/actor";
import { agentAuthor } from "./agent-author";
import { getAgent } from "./get-agent";
import type { ApiAgent } from "./to-api-agent";
import { writeAgent } from "./write-agent";

/** A manager agent adds an agent to its own workspace. */
export async function createAgent(actor: Actor, input: AgentInput): Promise<ApiAgent> {
  const { workspaceSlug, mailDomain } = actor;
  const { id } = await writeAgent({ ...agentAuthor(actor), workspaceSlug, mailDomain }, input);
  return getAgent(actor, id);
}
