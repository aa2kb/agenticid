import { ApiProblemError } from "../api/problem";
import { can } from "./access";
import type { DriveRow, Who } from "./access";
import { openDrive } from "./open-drive";

/** Opens a Shared Drive to see or change who has access, which only its owner may do. */
export async function openSharing(who: Who, driveId: string): Promise<DriveRow> {
  const { drive, role } = await openDrive(who, driveId);
  if (drive.kind === "private") {
    throw new ApiProblemError(409, "private_drive", "My Drive is private and cannot be shared");
  }
  if (!can.manage(role)) {
    throw new ApiProblemError(403, "forbidden", "Only the owner can manage who has access");
  }
  return drive;
}
