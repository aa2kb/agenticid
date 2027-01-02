import { driveBuckets } from "@schema";
import { and, eq, ne, sql } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";
import { errorText } from "../databases/error-text";
import { logFailure } from "../log-failure";
import type { BucketRow } from "./access";
import { configuredStore } from "./configured-store";

/** Changes the bucket's row, unless another call has marked it ready already. */
async function updateUnlessReady(
  { id }: BucketRow,
  changes: Parameters<ReturnType<typeof db.update<typeof driveBuckets>>["set"]>[0],
): Promise<void> {
  await db
    .update(driveBuckets)
    .set(changes)
    .where(and(eq(driveBuckets.id, id), ne(driveBuckets.status, "ready")));
}

/**
 * Makes sure the drive's bucket exists, then marks it ready. Safe to repeat and to run twice at once: every attempt
 * uses the stored physical name, R2 answers "already yours" for a bucket an earlier attempt created, and the drive is
 * marked ready only after R2 answered.
 */
export async function provision(bucket: BucketRow): Promise<void> {
  if (bucket.status === "ready") return;
  const store = configuredStore();
  const attempts = sql`${driveBuckets.attempts} + 1`;
  await updateUnlessReady(bucket, { attempts, updatedAt: new Date() });
  try {
    await store.createBucket(bucket.physicalName);
  } catch (error) {
    const lastError = errorText(error);
    await updateUnlessReady(bucket, { status: "failed", lastError, updatedAt: new Date() });
    logFailure(`Drive bucket ${bucket.id} could not be provisioned`, "error")(error);
    throw new ApiProblemError(
      503,
      "drive_not_ready",
      "The drive's storage is not ready yet. Try again",
    );
  }
  const now = new Date();
  await updateUnlessReady(bucket, {
    status: "ready",
    lastError: "",
    readyAt: now,
    updatedAt: now,
  });
}
