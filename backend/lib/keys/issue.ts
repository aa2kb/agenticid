/**
 * A new key, returned once. For another agent (manager only) its existing keys stay. For the caller's own agent it
 * is a rotation: the key that made the request stops working in the same transaction.
 */
import { apiKeys } from "@schema";
import { and, db, eq } from "void/db";
import { auditByAgent } from "../agents/audit-entry";
import { getAgent } from "../agents/read";
import { ApiProblem } from "../api/problem";
import { newId } from "../ids";
import type { Actor } from "./actor";
import { findKey, toKeyInfo, type ApiKeyInfo } from "./read";
import { scopesFor } from "./scopes";
import { hashKey, newKeySecret, shownPrefix } from "./secret";

export type IssuedKey = { key: string; apiKey: ApiKeyInfo };

async function stillValid(actor: Actor): Promise<boolean> {
  return !(await findKey(actor, actor.keyId)).revokedAt;
}

export async function issueKey(actor: Actor, agentId: string): Promise<IssuedKey> {
  const agent = await getAgent(actor, agentId);
  if (agent.status !== "active") throw new ApiProblem(409, "agent_not_active", "Keys are issued for active agents only");
  const rotation = agentId === actor.agentId;
  const key = newKeySecret();
  const createdAt = new Date();
  const row = {
    id: newId("key"),
    workspaceId: actor.workspaceId,
    agentId,
    hash: await hashKey(key),
    prefix: shownPrefix(key),
    scopes: (rotation ? actor.scopes : scopesFor(agent.manager ? "agents:write" : "")).join(" "),
    createdAt,
    lastUsedAt: null,
    revokedAt: null,
  };
  const insert = db.insert(apiKeys).values(row);
  const audit = auditByAgent(actor, rotation ? "api_key.rotated" : "api_key.issued", "api_key", row.id, createdAt);
  const retire = db.update(apiKeys).set({ revokedAt: createdAt }).where(and(eq(apiKeys.workspaceId, actor.workspaceId), eq(apiKeys.id, actor.keyId)));
  try {
    await db.batch(rotation ? [insert, retire, audit] : [insert, audit]);
  } catch (error) {
    // The calling key was revoked while this request ran: nothing was written, and it gets no successor.
    if (rotation && !(await stillValid(actor))) throw new ApiProblem(401, "unauthorized", "A valid API key is required");
    throw error;
  }
  return { key, apiKey: toKeyInfo(row) };
}
