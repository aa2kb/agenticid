import type { driveNodes } from "@schema";

export type NodeRow = typeof driveNodes.$inferSelect;

export type NodeInfo = {
  id: string;
  kind: "folder" | "file";
  name: string;
  parentId: string | null;
  contentType: string | null;
  size: number | null;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
};

/** A file or folder as the API shows it; `creators` holds the agents' display names by id. */
export const toInfo = (node: NodeRow, creators: ReadonlyMap<string, string>): NodeInfo => ({
  id: node.id,
  kind: node.kind,
  name: node.name,
  parentId: node.parentId || null,
  contentType: node.kind === "file" ? node.contentType : null,
  size: node.kind === "file" ? node.sizeBytes : null,
  createdBy: creators.get(node.createdByAgentId) ?? "",
  createdAt: node.createdAt.getTime(),
  updatedAt: node.updatedAt.getTime(),
});
