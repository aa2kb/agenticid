import type { apiKeys } from "@schema";

export type KeyRow = typeof apiKeys.$inferSelect;

export type ApiKeyInfo = {
  id: string;
  agentId: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};

/** Safe key metadata: never the key or its hash. */
export const toKeyInfo = (row: KeyRow): ApiKeyInfo => ({
  id: row.id,
  agentId: row.agentId,
  name: row.name,
  prefix: row.prefix,
  scopes: row.scopes.split(" "),
  createdAt: row.createdAt.toISOString(),
  lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  revokedAt: row.revokedAt?.toISOString() ?? null,
});
