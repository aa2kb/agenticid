import { apiKeys } from "@schema";
import { and, desc, eq } from "void/db";

import { db } from "@/server/database";

import { owners } from "../workspace/sharing";
import type { Principal } from "../workspace/sharing";
import { toKeyInfo } from "./to-key-info";
import type { ApiKeyInfo, KeyRow } from "./to-key-info";

export type OwnedKey = ApiKeyInfo & { owner: Principal };

const PAGE_SIZE = 25;

function withOwner(row: KeyRow, people: Map<string, Principal>): OwnedKey {
  const owner = people.get(row.agentId);
  // The database refuses a key without its agent, and agents are never deleted.
  if (!owner) throw new Error("A key has no agent");
  return { ...toKeyInfo(row), owner };
}

/** The keys of a workspace, or of one agent in it, newest first: all of them, or one page from `offset`. */
export async function inventory(
  workspaceId: string,
  agentId?: string,
  offset?: number,
): Promise<OwnedKey[]> {
  const query = db
    .select()
    .from(apiKeys)
    .where(
      and(eq(apiKeys.workspaceId, workspaceId), agentId ? eq(apiKeys.agentId, agentId) : undefined),
    )
    .orderBy(desc(apiKeys.createdAt), desc(apiKeys.id));
  const rows = await (offset === undefined ? query : query.limit(PAGE_SIZE).offset(offset));
  const people = await owners(
    workspaceId,
    rows.map((row) => row.agentId),
  );
  return rows.map((row) => withOwner(row, people));
}
