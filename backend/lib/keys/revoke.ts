/** Revocation is final and idempotent. */
import { apiKeys } from "@schema";
import { and, eq, isNull } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditByAgent } from "../agents/audit-entry";
import { requireAdmin } from "./access";
import type { Actor } from "./actor";
import { findKey, toKeyInfo } from "./read";
import type { ApiKeyInfo } from "./read";

export async function revokeKey(actor: Actor, keyId: string): Promise<ApiKeyInfo> {
  requireAdmin(actor);
  const row = await findKey(actor, keyId);
  if (row.revokedAt) return toKeyInfo(row);
  const revokedAt = new Date();
  await atomic([
    db
      .update(apiKeys)
      .set({ revokedAt })
      .where(
        and(
          eq(apiKeys.workspaceId, actor.workspaceId),
          eq(apiKeys.id, keyId),
          isNull(apiKeys.revokedAt),
        ),
      ),
    auditByAgent(actor, "api_key.revoked", "api_key", keyId, revokedAt),
  ]);
  return toKeyInfo({ ...row, revokedAt });
}
