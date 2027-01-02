import { agents } from "@schema";
import { eq, or } from "void/db";

import { notFound } from "../api/not-found";
import type { Actor } from "../keys/actor";
import { selectAgents } from "./select-agents";
import { toApiAgent } from "./to-api-agent";
import type { ApiAgent } from "./to-api-agent";

/** An agent by id or by slug (the console and the CLI say slug), or the same 404. */
export async function getAgentByRef(
  actor: Pick<Actor, "workspaceId">,
  ref: string,
): Promise<ApiAgent> {
  const [row] = await selectAgents(actor.workspaceId, or(eq(agents.id, ref), eq(agents.slug, ref)));
  if (!row) throw notFound();
  return toApiAgent(row);
}
