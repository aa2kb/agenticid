import type { DriveRow } from "./access";
import { findNode } from "./find-node";
import { MAX_DEPTH } from "./limits";
import type { NodeRow } from "./node-info";

/**
 * The folders from the root of the drive down to this one, itself included; empty for the root, whose id is empty.
 * Answers 404 when the drive has no such folder.
 */
export async function folderTrail(
  { id: driveId, workspaceId }: DriveRow,
  folderId: string,
): Promise<NodeRow[]> {
  const trail: NodeRow[] = [];
  let id = folderId;
  while (id && trail.length <= MAX_DEPTH + 1) {
    const folder = await findNode({ workspaceId, driveId, id, kind: "folder" });
    trail.unshift(folder);
    id = folder.parentId;
  }
  return trail;
}
