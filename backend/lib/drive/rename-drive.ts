import { drives } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblemError } from "../api/problem";
import { can } from "./access";
import type { Who } from "./access";
import { checkedName } from "./checked-name";
import type { DriveInfo } from "./describe-drives";
import { driveAudit } from "./drive-audit";
import { driveInfo } from "./drive-info";
import { DRIVE_NAME_MAX } from "./limits";
import { openDrive } from "./open-drive";

/** Display metadata only: the bucket, the keys and the files never depend on the name. */
export async function renameDrive(who: Who, driveId: string, rawName: string): Promise<DriveInfo> {
  const { drive, role } = await openDrive(who, driveId);
  if (drive.kind === "private") {
    throw new ApiProblemError(409, "private_drive", "My Drive keeps its name");
  }
  if (!can.manage(role)) {
    throw new ApiProblemError(403, "forbidden", "Only the owner can rename a Shared Drive");
  }
  const { name } = checkedName(rawName, DRIVE_NAME_MAX);
  const now = new Date();
  await atomic([
    db
      .update(drives)
      .set({ name, updatedAt: now })
      .where(and(eq(drives.workspaceId, who.workspaceId), eq(drives.id, drive.id))),
    driveAudit(who, "drive.renamed", { driveId: drive.id, at: now }),
  ]);
  return driveInfo(who, drive.id);
}
