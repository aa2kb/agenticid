import type { Who } from "./access";
import type { NodeInfo } from "./node-info";
import { nodeWithDrive } from "./node-with-drive";

/** One file's or folder's details, for an agent that may read the drive. */
export async function fileInfo(who: Who, driveId: string, nodeId: string): Promise<NodeInfo> {
  const { n: node } = await nodeWithDrive(who, driveId, nodeId);
  return node;
}
