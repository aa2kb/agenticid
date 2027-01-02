import { driveBuckets, drives } from "@schema";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ensureTeamUuid } from "../databases/ensure-team-uuid";
import { newId } from "../ids";
import type { BucketRow, DriveRow, Who } from "./access";
import { driveAudit } from "./drive-audit";
import { logicalKey } from "./logical-key";
import { physicalBucketName } from "./physical-bucket-name";

/** The row that maps a drive to its bucket: status provisioning, with the physical name it keeps for good. */
async function planBucket({ createdAt, id, workspaceId }: DriveRow): Promise<BucketRow> {
  const teamUuid = await ensureTeamUuid(workspaceId);
  const bucketUuid = crypto.randomUUID();
  return {
    id: newId("db"),
    workspaceId,
    driveId: id,
    teamUuid,
    bucketUuid,
    logicalKey: logicalKey(teamUuid, bucketUuid),
    physicalName: physicalBucketName(teamUuid, bucketUuid),
    status: "provisioning",
    attempts: 0,
    lastError: "",
    createdAt,
    updatedAt: createdAt,
    readyAt: null,
  };
}

/** Writes a new drive of the agent with its bucket row, in one transaction. The bucket itself is made later. */
export async function insertDrive(
  who: Who,
  { kind, name }: Pick<DriveRow, "kind" | "name">,
): Promise<{ drive: DriveRow; bucket: BucketRow }> {
  const now = new Date();
  const { agentId: ownerAgentId, workspaceId } = who;
  const id = newId("drv");
  const drive = { id, workspaceId, kind, name, ownerAgentId, createdAt: now, updatedAt: now };
  const bucket = await planBucket(drive);
  const action = kind === "private" ? "drive.private_created" : "drive.created";
  await atomic([
    db.insert(drives).values(drive),
    db.insert(driveBuckets).values(bucket),
    driveAudit(who, action, { driveId: id, at: now }),
  ]);
  return { drive, bucket };
}
