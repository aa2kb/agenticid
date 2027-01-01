import type { DriveNode } from "@/lib/api/operations";

import { notFound } from "../api/not-found";

/** The file or folder in an answer. The API describes it as possibly missing; it always sends one. */
export function readNode(node: DriveNode): NonNullable<DriveNode> {
  if (node !== null) return node;
  throw notFound("The API did not describe the file or folder");
}
