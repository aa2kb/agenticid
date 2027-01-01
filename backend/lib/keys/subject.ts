import { getAgentByRef } from "../agents/read";
import { ApiProblem } from "../api/problem";
import { requireAdmin } from "./access";
import type { Actor } from "./actor";

/** Only data readers consume readAgentId. The principal and audit identity never change. */
export async function forReading(actor: Actor, ref?: string): Promise<Actor> {
  if (ref === undefined) return actor;
  if (!ref.trim()) throw new ApiProblem(400, "invalid_request", "Choose one agent");
  const target = await getAgentByRef(actor, ref);
  if (target.id === actor.agentId) return actor;
  requireAdmin(actor);
  return { ...actor, readAgentId: target.id };
}

export const dataPath = (path: string): boolean =>
  /^\/v1\/(me\/(messages|threads)|drives|repos|databases|items|search)(\/|$)/.test(path);
