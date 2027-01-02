import { loadCreators } from "./load-creators";
import { toInfo } from "./node-info";
import type { NodeInfo, NodeRow } from "./node-info";

/** One file or folder as the API shows it. */
export const describeNode = async (node: NodeRow): Promise<NodeInfo> =>
  toInfo(node, await loadCreators(node.workspaceId, [node]));
