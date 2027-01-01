import { searchIndexes } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { IndexRow, IndexSource } from "./index-row";

/** The registry row of a source, when it has one. */
export async function findIndex({
  workspaceId,
  kind,
  sourceId,
}: IndexSource): Promise<IndexRow | undefined> {
  const [row] = await db
    .select()
    .from(searchIndexes)
    .where(
      and(
        eq(searchIndexes.workspaceId, workspaceId),
        eq(searchIndexes.kind, kind),
        eq(searchIndexes.sourceId, sourceId),
      ),
    )
    .limit(1);
  return row;
}
