import { agents } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import type { NodeRow } from "./node-info";

/** The names of the agents that made these files and folders, by agent id. */
export async function loadCreators(
  workspaceId: string,
  rows: readonly NodeRow[],
): Promise<ReadonlyMap<string, string>> {
  const ids = [...new Set(rows.map((node) => node.createdByAgentId))];
  if (ids.length === 0) return new Map();
  const named = await db
    .select({ id: agents.id, name: agents.displayName })
    .from(agents)
    .where(and(eq(agents.workspaceId, workspaceId), inArray(agents.id, ids)));
  return new Map(named.map(({ id, name }) => [id, name]));
}
