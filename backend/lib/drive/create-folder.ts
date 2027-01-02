import { newId } from "../ids";
import type { Who } from "./access";
import { describeNode } from "./describe-node";
import { insertNode } from "./insert-node";
import type { NodeInfo } from "./node-info";
import { openForWriting } from "./open-for-writing";

/** Creates a folder in a folder of the drive, or in its root. */
export async function createFolder(
  who: Who,
  driveId: string,
  { name, parentId = "" }: { parentId?: string | undefined; name: string },
): Promise<NodeInfo> {
  const { place } = await openForWriting(who, { driveId, parentId }, name);
  const folder = await insertNode(who, {
    ...place,
    id: newId("nd"),
    kind: "folder",
    contentType: "",
    sizeBytes: 0,
    objectKey: "",
  });
  return describeNode(folder);
}
