import { driveNodes, searchIndexes } from "@schema";
import { and, eq, isNull } from "void/db";

import { db } from "@/server/database";

/** The drives that hold a file and have no index. */
export async function unindexedDrives(workspaceId: string): Promise<string[]> {
  const rows = await db
    .selectDistinct({ id: driveNodes.driveId })
    .from(driveNodes)
    .leftJoin(
      searchIndexes,
      and(
        eq(searchIndexes.workspaceId, driveNodes.workspaceId),
        eq(searchIndexes.kind, "drive"),
        eq(searchIndexes.sourceId, driveNodes.driveId),
      ),
    )
    .where(
      and(
        eq(driveNodes.workspaceId, workspaceId),
        eq(driveNodes.kind, "file"),
        isNull(searchIndexes.id),
      ),
    );
  return rows.map((row) => row.id);
}
