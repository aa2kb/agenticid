import { driveNodes } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";

export type NodeLite = {
  id: string;
  name: string;
  parentId: string;
  kind: "folder" | "file";
  driveId: string;
};

/** Where a folder or a file is stored. It says nothing about who may open it: ask the drive before you name it to anyone. */
export async function loadNode(workspaceId: string, id: string): Promise<NodeLite> {
  const [node] = await db
    .select({
      id: driveNodes.id,
      name: driveNodes.name,
      parentId: driveNodes.parentId,
      kind: driveNodes.kind,
      driveId: driveNodes.driveId,
    })
    .from(driveNodes)
    .where(and(eq(driveNodes.workspaceId, workspaceId), eq(driveNodes.id, id)))
    .limit(1);
  if (!node) throw notFound();
  return node;
}
