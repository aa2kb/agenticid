import { driveBuckets, driveNodes, searchPdfs } from "@schema";
import { and, asc, eq, inArray, isNull, lt, ne, or } from "void/db";
import type { SQL } from "void/db";

import { db } from "@/server/database";

import { expiredLease } from "./expired-lease";
import { PDF_LIMIT } from "./split-pdf";

const MAX_ATTEMPTS = 3;

/** A PDF whose page ranges are not prepared yet, and what an earlier attempt left. */
export type WaitingPdf = {
  file: typeof driveNodes.$inferSelect;
  bucket: string;
  prior: typeof searchPdfs.$inferSelect | null;
};

/** True for a file that was never tried, or whose last attempt failed or was left and may be repeated. */
const isDue = (now: Date): SQL | undefined =>
  or(
    isNull(searchPdfs.nodeId),
    and(ne(searchPdfs.status, "ready"), lt(searchPdfs.attempts, MAX_ATTEMPTS), expiredLease(now)),
  );

/** The oldest PDF in these drives that waits for its first or its next attempt. */
export async function nextPdf(driveIds: string[], now: Date): Promise<WaitingPdf | undefined> {
  const [row] = await db
    .select({ file: driveNodes, bucket: driveBuckets.physicalName, prior: searchPdfs })
    .from(driveNodes)
    .innerJoin(
      driveBuckets,
      and(
        eq(driveBuckets.workspaceId, driveNodes.workspaceId),
        eq(driveBuckets.driveId, driveNodes.driveId),
      ),
    )
    .leftJoin(searchPdfs, eq(searchPdfs.nodeId, driveNodes.id))
    .where(
      and(
        inArray(driveNodes.driveId, driveIds),
        eq(driveNodes.contentType, "application/pdf"),
        eq(driveNodes.kind, "file"),
        eq(driveBuckets.status, "ready"),
        lt(driveNodes.sizeBytes, PDF_LIMIT + 1),
        isDue(now),
      ),
    )
    .orderBy(asc(driveNodes.createdAt), asc(driveNodes.id))
    .limit(1);
  return row;
}
