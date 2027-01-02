/**
 * A new agent with its mail address: agent, mailbox and audit entry together, or nothing. The console and /v1 both
 * write through here, so the agent limit holds for both.
 */
import { agents, mailboxes } from "@schema";
import { and, count, eq } from "void/db";

import { AGENT_LIMIT } from "@/lib/agent/rules";
import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";
import type { AgentInput } from "../api/schemas";
import { newId } from "../ids";
import { ensureAllAgents } from "../teams/ensure-all-agents";
import { atomic } from "../transaction";
import { assertManager } from "./assert-manager";
import type { Author } from "./audit-entry";
import { joinableTeams } from "./joinable-teams";
import { newAgentRows } from "./new-agent-rows";
import { newMailbox } from "./new-mailbox";

/** Where a new agent goes, and who is recorded as adding it: an agent with a key, or a member in the console. */
export type Creator = Author & { workspaceSlug: string; mailDomain: string };

async function slugTaken(workspaceId: string, slug: string): Promise<boolean> {
  const rows = await db
    .select({ id: agents.id })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), eq(agents.slug, slug)))
    .limit(1);
  return rows.length > 0;
}

/** Every agent counts, deactivated included: it still holds its address and mailbox. */
async function atAgentLimit(workspaceId: string): Promise<boolean> {
  const [row] = await db
    .select({ total: count() })
    .from(agents)
    .where(eq(agents.workspaceId, workspaceId));
  return (row?.total ?? 0) >= AGENT_LIMIT;
}

async function addressOf(workspaceId: string, agentId: string): Promise<string> {
  const [mailbox] = await db
    .select({ address: mailboxes.address })
    .from(mailboxes)
    .where(and(eq(mailboxes.workspaceId, workspaceId), eq(mailboxes.agentId, agentId)))
    .limit(1);
  if (!mailbox) throw new Error("A new agent has no mailbox");
  return mailbox.address;
}

const taken = (): ApiProblemError =>
  new ApiProblemError(409, "slug_taken", "slug is already used in this workspace");

/** Refuses an agent the workspace has no room for, a slug in use and a manager it cannot have. */
async function assertRoom(workspaceId: string, { slug, managerId }: AgentInput): Promise<void> {
  // A soft cap: requests at the same moment can pass it by one or two.
  if (await atAgentLimit(workspaceId)) {
    throw new ApiProblemError(409, "agent_limit", `A workspace can have ${AGENT_LIMIT} agents`);
  }
  if (await slugTaken(workspaceId, slug)) throw taken();
  if (managerId) await assertManager(workspaceId, managerId);
}

/** Adds the agent and returns its id and mail address. */
export async function writeAgent(
  creator: Creator,
  input: AgentInput,
): Promise<{ id: string; address: string }> {
  const { workspaceId } = creator;
  await assertRoom(workspaceId, input);
  const teamIds = await joinableTeams(workspaceId, input.teamIds);
  await ensureAllAgents(workspaceId);
  const mailbox = await newMailbox(creator, input.slug);
  const id = newId("ag");
  try {
    await atomic(newAgentRows(creator, { id, input, mailbox, teamIds }));
  } catch (error) {
    // Two requests for one slug at the same moment: the unique columns rejected the second.
    if (await slugTaken(workspaceId, input.slug)) throw taken();
    throw error;
  }
  return { id, address: await addressOf(workspaceId, id) };
}
