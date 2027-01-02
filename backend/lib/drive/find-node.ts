import { driveNodes } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import type { NodeRow } from "./node-info";

type Wanted = Pick<NodeRow, "workspaceId" | "driveId" | "id"> & {
  /** Only a node of this kind; either kind when left out. */
  kind?: NodeRow["kind"];
};

/** One file or folder of a drive; 404 when the drive has none like it. The caller must have opened the drive. */
export async function findNode({ driveId, id, kind, workspaceId }: Wanted): Promise<NodeRow> {
  const [node] = await db
    .select()
    .from(driveNodes)
    .where(
      and(
        eq(driveNodes.workspaceId, workspaceId),
        eq(driveNodes.driveId, driveId),
        eq(driveNodes.id, id),
        kind ? eq(driveNodes.kind, kind) : undefined,
      ),
    )
    .limit(1);
  if (!node) throw notFound();
  return node;
}
