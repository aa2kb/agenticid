import { driveBuckets, driveNodes, searchPdfs } from "@schema";
import { and, asc, eq, isNull, ne, or } from "void/db";

import { db } from "@/server/database";

import type { BucketStore } from "../drive/bucket-store";
import { expiredLease } from "./expired-lease";
import { removeParts } from "./remove-parts";

/** A deleted node stops matching immediately. Keep the cleanup receipt until every delete succeeds. */
export async function cleanUpPdf(store: BucketStore, now: Date): Promise<void> {
  const [row] = await db
    .select({ manifest: searchPdfs, bucket: driveBuckets.physicalName })
    .from(searchPdfs)
    .leftJoin(driveNodes, eq(searchPdfs.nodeId, driveNodes.id))
    .innerJoin(
      driveBuckets,
      and(
        eq(searchPdfs.workspaceId, driveBuckets.workspaceId),
        eq(searchPdfs.driveId, driveBuckets.driveId),
      ),
    )
    .where(and(isNull(driveNodes.id), or(ne(searchPdfs.status, "working"), expiredLease(now))))
    .orderBy(asc(searchPdfs.updatedAt))
    .limit(1);
  if (!row) return;
  await removeParts(store, row.bucket, row.manifest);
  await db.delete(searchPdfs).where(eq(searchPdfs.nodeId, row.manifest.nodeId));
}
