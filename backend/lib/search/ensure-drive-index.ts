import { driveBuckets } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { provisionIndex } from "./provision-index";

/** Called after a file is stored: the drive's index exists from its first file on (an agent's private drive and a shared one alike). */
export async function ensureDriveIndex(workspaceId: string, driveId: string): Promise<void> {
  const [bucket] = await db
    .select()
    .from(driveBuckets)
    .where(and(eq(driveBuckets.workspaceId, workspaceId), eq(driveBuckets.driveId, driveId)))
    .limit(1);
  if (bucket?.status !== "ready") return;
  await provisionIndex({
    workspaceId,
    kind: "drive",
    sourceId: driveId,
    signature: bucket.physicalName,
    specFor: (instance) => ({
      kind: "drive",
      instance,
      workspaceId,
      bucket: bucket.physicalName,
    }),
  });
}
