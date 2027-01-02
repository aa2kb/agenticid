import { agents } from "@schema";
import { eq } from "void/db";

import { notFound } from "../api/not-found";
import type { Actor } from "../keys/actor";
import { selectAgents } from "./select-agents";
import { toApiAgent } from "./to-api-agent";
import type { ApiAgent } from "./to-api-agent";

/** Throws the same 404 for an id that does not exist and one of another workspace. */
export async function getAgent(actor: Actor, agentId: string): Promise<ApiAgent> {
  const [row] = await selectAgents(actor.workspaceId, eq(agents.id, agentId));
  if (!row) throw notFound();
  return toApiAgent(row);
}
