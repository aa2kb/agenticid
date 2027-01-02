import { getAgentByRef } from "../agents/get-agent-by-ref";
import { ApiProblemError } from "../api/problem";
import type { Actor } from "./actor";
import { requireAdmin } from "./require-admin";

/** Only data readers consume readAgentId. The principal and audit identity never change. */
export async function forReading(actor: Actor, ref?: string): Promise<Actor> {
  if (ref === undefined) return actor;
  if (!ref.trim()) throw new ApiProblemError(400, "invalid_request", "Choose one agent");
  const target = await getAgentByRef(actor, ref);
  if (target.id === actor.agentId) return actor;
  requireAdmin(actor);
  return { ...actor, readAgentId: target.id };
}
