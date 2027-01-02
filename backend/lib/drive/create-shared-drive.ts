import { drives } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";
import type { Who } from "./access";
import { checkedName } from "./checked-name";
import type { DriveInfo } from "./describe-drives";
import { driveInfo } from "./drive-info";
import { insertDrive } from "./insert-drive";
import { DRIVE_NAME_MAX, MAX_SHARED_DRIVES_PER_AGENT } from "./limits";
import { provision } from "./provision";

async function checkDriveLimit({ agentId, workspaceId }: Who): Promise<void> {
  const isOwned = and(
    eq(drives.workspaceId, workspaceId),
    eq(drives.ownerAgentId, agentId),
    eq(drives.kind, "shared"),
  );
  if ((await db.$count(drives, isOwned)) < MAX_SHARED_DRIVES_PER_AGENT) return;
  const message = `An agent can own ${MAX_SHARED_DRIVES_PER_AGENT} Shared Drives`;
  throw new ApiProblemError(409, "drive_limit", message);
}

/** Creates a Shared Drive owned by the agent and tries to provision its bucket; a failure leaves it retryable. */
export async function createSharedDrive(who: Who, rawName: string): Promise<DriveInfo> {
  const { name } = checkedName(rawName, DRIVE_NAME_MAX);
  await checkDriveLimit(who);
  const { bucket, drive } = await insertDrive(who, { kind: "shared", name });
  try {
    await provision(bucket);
  } catch (error) {
    // The drive exists and is listed with its storage state; creating it did not fail.
    if (!(error instanceof ApiProblemError)) throw error;
  }
  return driveInfo(who, drive.id);
}
