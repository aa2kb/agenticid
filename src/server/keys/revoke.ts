/** Revocation is final. Repeating it changes nothing. A worker can revoke only its own agent's keys. */
import { apiKeys } from "@schema";
import { and, db, eq, isNull } from "void/db";
import { auditByAgent } from "../agents/audit-entry";
import { forbidden } from "../api/problem";
import type { Actor } from "./actor";
import { findKey, toKeyInfo, type ApiKeyInfo } from "./read";
import { AGENTS_WRITE } from "./scopes";

export async function revokeKey(actor: Actor, keyId: string): Promise<ApiKeyInfo> {
  const manager = actor.scopes.includes(AGENTS_WRITE);
  // A worker hears "forbidden" for every key that is not its own, existing or not.
  const row = await findKey(actor, keyId).catch((error) => {
    throw manager ? error : forbidden();
  });
  if (!manager && row.agentId !== actor.agentId) throw forbidden();
  if (row.revokedAt) return toKeyInfo(row);
  const revokedAt = new Date();
  await db.batch([
    db.update(apiKeys).set({ revokedAt }).where(and(eq(apiKeys.workspaceId, actor.workspaceId), eq(apiKeys.id, keyId), isNull(apiKeys.revokedAt))),
    auditByAgent(actor, "api_key.revoked", "api_key", keyId, revokedAt),
  ]);
  return toKeyInfo({ ...row, revokedAt });
}
