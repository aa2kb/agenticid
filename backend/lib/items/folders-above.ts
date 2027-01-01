import { nullWhenRefused } from "../api/null-when-refused";
import { loadNode } from "./load-node";
import type { NodeLite } from "./load-node";

const MAX_DEPTH = 40;

/** The folders around a node of a drive the asker has already opened, the outermost first. */
export async function foldersAbove(workspaceId: string, node: NodeLite): Promise<NodeLite[]> {
  const above: NodeLite[] = [];
  let { parentId } = node;
  while (parentId && above.length < MAX_DEPTH) {
    const folder = await loadNode(workspaceId, parentId).catch(nullWhenRefused);
    if (folder?.driveId !== node.driveId) break;
    above.unshift(folder);
    ({ parentId } = folder);
  }
  return above;
}
