import { apiKeys } from "@schema";
import { and, eq, isNull } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import type { Author } from "../agents/audit-entry";
import { toKeyInfo } from "./to-key-info";
import type { ApiKeyInfo, KeyRow } from "./to-key-info";

/** Revocation is final and idempotent: a key that already ended keeps its first time and gets no second audit row. */
export async function endKey(author: Author, row: KeyRow): Promise<ApiKeyInfo> {
  if (row.revokedAt) return toKeyInfo(row);
  const revokedAt = new Date();
  await atomic([
    db
      .update(apiKeys)
      .set({ revokedAt })
      .where(
        and(
          eq(apiKeys.workspaceId, author.workspaceId),
          eq(apiKeys.id, row.id),
          isNull(apiKeys.revokedAt),
        ),
      ),
    auditEntry(author, "api_key.revoked", "api_key", row.id, revokedAt),
  ]);
  return toKeyInfo({ ...row, revokedAt });
}
