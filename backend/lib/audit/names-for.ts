import { apiKeys } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import { distinctIds } from "./distinct-ids";
import type { AuditRow } from "./distinct-ids";
import { rowNames } from "./row-names";
import type { Names } from "./row-names";

type KeyRow = Pick<typeof apiKeys.$inferSelect, "id" | "agentId" | "prefix">;

async function keysOf(workspaceId: string, ids: string[]): Promise<KeyRow[]> {
  if (ids.length === 0) return [];
  return db
    .select({ id: apiKeys.id, agentId: apiKeys.agentId, prefix: apiKeys.prefix })
    .from(apiKeys)
    .where(and(eq(apiKeys.workspaceId, workspaceId), inArray(apiKeys.id, ids)));
}

const targetOf =
  (type: string) =>
  (row: AuditRow): string | null =>
    row.targetType === type ? row.targetId : null;

const actorOf =
  (type: string) =>
  (row: AuditRow): string | null =>
    row.actorType === type ? row.actorId : null;

const agentOf = (row: AuditRow): string | null => actorOf("agent")(row) ?? targetOf("agent")(row);

/** Names for the ids that appear in these rows. Anything deleted or unknown is simply missing: the id is shown then. */
export async function namesFor(workspaceId: string, rows: AuditRow[]): Promise<Names> {
  const keys = await keysOf(workspaceId, distinctIds(rows, targetOf("api_key")));
  const { agents, others } = await rowNames(workspaceId, {
    agents: [...new Set([...distinctIds(rows, agentOf), ...keys.map((key) => key.agentId)])],
    people: distinctIds(rows, actorOf("member")),
    messages: distinctIds(rows, targetOf("message")),
  });
  const keyNames = keys.map(
    ({ id, prefix, agentId }) => [id, `${prefix}… (${agents.get(agentId) ?? agentId})`] as const,
  );
  return new Map([...agents, ...others, ...keyNames]);
}
