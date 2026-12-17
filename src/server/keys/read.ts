/** Safe key metadata: never the key or its hash. */
import { apiKeys } from "@schema";
import { and, db, desc, eq } from "void/db";
import { notFound } from "../api/problem";
import type { Actor } from "./actor";

export type ApiKeyInfo = {
  id: string;
  agentId: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
};

type Row = typeof apiKeys.$inferSelect;

export const toKeyInfo = (row: Row): ApiKeyInfo => ({
  id: row.id,
  agentId: row.agentId,
  prefix: row.prefix,
  scopes: row.scopes.split(" "),
  createdAt: row.createdAt.toISOString(),
  lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  revokedAt: row.revokedAt?.toISOString() ?? null,
});

export async function listKeys(actor: Actor, agentId: string): Promise<ApiKeyInfo[]> {
  const rows = await db
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.workspaceId, actor.workspaceId), eq(apiKeys.agentId, agentId)))
    .orderBy(desc(apiKeys.createdAt), desc(apiKeys.id));
  return rows.map(toKeyInfo);
}

export async function findKey(actor: Actor, keyId: string): Promise<Row> {
  const [row] = await db.select().from(apiKeys).where(and(eq(apiKeys.workspaceId, actor.workspaceId), eq(apiKeys.id, keyId))).limit(1);
  if (!row) throw notFound();
  return row;
}
