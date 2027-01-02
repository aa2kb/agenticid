import { notFound } from "../api/not-found";
import { can } from "./access";
import type { DriveRow, Role, Who } from "./access";
import { describeNode } from "./describe-node";
import { findNode } from "./find-node";
import type { NodeInfo } from "./node-info";
import { openDrive } from "./open-drive";

/** A file or folder (`n`) with the drive that authorized it (`d`), for its breadcrumb and comment permission. */
export async function nodeWithDrive(
  who: Who,
  driveId: string,
  nodeId: string,
): Promise<{ n: NodeInfo; d: Pick<DriveRow, "id" | "name"> & { role: Role } }> {
  const { drive, role } = await openDrive(who, driveId);
  if (!can.read(role)) throw notFound();
  const node = await findNode({ workspaceId: who.workspaceId, driveId, id: nodeId });
  return { n: await describeNode(node), d: { id: drive.id, name: drive.name, role } };
}
