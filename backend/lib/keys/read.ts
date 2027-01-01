import { apiKeys } from "@schema";
import { and, desc, eq } from "void/db";

import { db } from "@/server/database";

import { getAgentByRef } from "../agents/read";
import { notFound } from "../api/problem";
/** Safe key metadata: never the key or its hash. */
import { owners } from "../workspace/sharing";
import type { Principal } from "../workspace/sharing";
import { requireAdmin } from "./access";
import type { Actor } from "./actor";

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

type Row = typeof apiKeys.$inferSelect;

export const toKeyInfo = (row: Row): ApiKeyInfo => ({
  id: row.id,
  agentId: row.agentId,
  name: row.name,
  prefix: row.prefix,
  scopes: row.scopes.split(" "),
  createdAt: row.createdAt.toISOString(),
  lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  revokedAt: row.revokedAt?.toISOString() ?? null,
});

export async function listKeys(
  actor: Actor,
  ref?: string,
): Promise<(ApiKeyInfo & { owner: Principal })[]> {
  const agentId = ref
    ? (await getAgentByRef(actor, ref)).id
    : actor.role === "admin"
      ? undefined
      : actor.agentId;
  if (agentId !== actor.agentId) requireAdmin(actor);
  return inventory(actor.workspaceId, agentId);
}

export async function inventory(
  workspaceId: string,
  agentId?: string,
  offset?: number,
): Promise<(ApiKeyInfo & { owner: Principal })[]> {
  const query = db
    .select()
    .from(apiKeys)
    .where(
      and(eq(apiKeys.workspaceId, workspaceId), agentId ? eq(apiKeys.agentId, agentId) : undefined),
    )
    .orderBy(desc(apiKeys.createdAt), desc(apiKeys.id));
  const rows = await (offset === undefined ? query : query.limit(25).offset(offset));
  const people = await owners(
    workspaceId,
    rows.map((k) => k.agentId),
  );
  return rows.map((k) => ({ ...toKeyInfo(k), owner: people.get(k.agentId)! }));
}

export async function findKey(actor: Actor, keyId: string): Promise<Row> {
  const [row] = await db
    .select()
    .from(apiKeys)
    .where(and(eq(apiKeys.workspaceId, actor.workspaceId), eq(apiKeys.id, keyId)))
    .limit(1);
  if (!row) throw notFound();
  return row;
}
