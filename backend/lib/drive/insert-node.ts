import { driveNodes } from "@schema";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { isUniqueViolation } from "../is-unique-violation";
import type { Who } from "./access";
import { driveAudit } from "./drive-audit";
import { nameTaken } from "./name-taken";
import type { NodeRow } from "./node-info";

const ACTIONS = { folder: "drive.folder_created", file: "drive.file_uploaded" } as const;

/** Writes a new file or folder of the agent, with its audit row. Answers with the stored row. */
export async function insertNode(
  who: Who,
  node: Omit<NodeRow, "createdByAgentId" | "createdAt" | "updatedAt">,
): Promise<NodeRow> {
  const at = new Date();
  const row = { ...node, createdByAgentId: who.agentId, createdAt: at, updatedAt: at };
  const audit = driveAudit(who, ACTIONS[node.kind], { driveId: node.driveId, at });
  try {
    await atomic([db.insert(driveNodes).values(row), audit]);
  } catch (error) {
    // The name can come into the folder after the check.
    throw isUniqueViolation(error) ? nameTaken() : error;
  }
  return row;
}
