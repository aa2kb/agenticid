import { auditEntry } from "../agents/audit-entry";
import type { Who } from "./access";

type DriveAction =
  | "drive.private_created"
  | "drive.created"
  | "drive.renamed"
  | "drive.folder_created"
  | "drive.file_uploaded"
  | "drive.access_granted"
  | "drive.access_removed"
  | "drive.ownership_transferred";

/** The audit row of a change an agent made to a drive; add it to the same transaction as the change. */
export const driveAudit = (
  { agentId, workspaceId }: Who,
  action: DriveAction,
  { at, driveId }: { driveId: string; at: Date },
): ReturnType<typeof auditEntry> =>
  auditEntry({ workspaceId, actorType: "agent", actorId: agentId }, action, "drive", driveId, at);
