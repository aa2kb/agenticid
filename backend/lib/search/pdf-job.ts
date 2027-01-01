/** Prepare private, immutable page ranges in the connected drive. Cloudflare alone reads and indexes them. */
import { driveBuckets, driveNodes, searchPdfs } from "@schema";
import { and, asc, eq, inArray, isNull, lt, ne, or } from "void/db";

import { db } from "@/server/database";

import { bucketStore } from "../drive/current-store";
import type { BucketStore, NewObject } from "../drive/store";
import { logFailure } from "../log-failure";
import { connectedFor } from "./connected-for";
import { CONNECTED } from "./indexes";
import type { IndexRow } from "./indexes";
import { PDF_LIMIT, sectionKey, splitPdf } from "./pdf-sections";
import type { PdfRange } from "./pdf-sections";

const asText = (body: ArrayBuffer): NewObject => ({ body, contentType: "text/plain" });

const leaseMs = 15 * 60_000;
const maxAttempts = 3;
type Manifest = typeof searchPdfs.$inferSelect;

async function removeParts(store: BucketStore, bucket: string, manifest: Manifest): Promise<void> {
  for (const range of manifest.ranges) {
    await store.remove(bucket, sectionKey(manifest.nodeId, range));
  }
}

/** A deleted node stops matching immediately. Keep the cleanup receipt until every delete succeeds. */
async function cleanUp(store: BucketStore, now: Date): Promise<void> {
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
    .where(
      and(
        isNull(driveNodes.id),
        or(
          ne(searchPdfs.status, "working"),
          lt(searchPdfs.updatedAt, new Date(now.getTime() - leaseMs)),
        ),
      ),
    )
    .orderBy(asc(searchPdfs.updatedAt))
    .limit(1);
  if (!row) return;
  await removeParts(store, row.bucket, row.manifest);
  await db.delete(searchPdfs).where(eq(searchPdfs.nodeId, row.manifest.nodeId));
}

/** Reserve before parsing. Even a hard runtime stop consumes an attempt and cannot block other files forever. */
async function prepareOne(store: BucketStore, ids: string[], now: Date): Promise<boolean> {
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
        inArray(driveNodes.driveId, ids),
        eq(driveNodes.contentType, "application/pdf"),
        eq(driveNodes.kind, "file"),
        eq(driveBuckets.status, "ready"),
        lt(driveNodes.sizeBytes, PDF_LIMIT + 1),
        or(
          isNull(searchPdfs.nodeId),
          and(
            ne(searchPdfs.status, "ready"),
            lt(searchPdfs.attempts, maxAttempts),
            lt(searchPdfs.updatedAt, new Date(now.getTime() - leaseMs)),
          ),
        ),
      ),
    )
    .orderBy(asc(driveNodes.createdAt), asc(driveNodes.id))
    .limit(1);
  if (!row) return false;
  const { file, prior, bucket } = row;
  if (!connectedFor(file.workspaceId) || file.objectKey !== `nodes/${file.id}`) return false;
  const state = {
    status: "working" as const,
    attempts: (prior?.attempts ?? 0) + 1,
    updatedAt: now,
  };
  const claim = prior
    ? await db
        .update(searchPdfs)
        .set(state)
        .where(
          and(
            eq(searchPdfs.nodeId, file.id),
            eq(searchPdfs.attempts, prior.attempts),
            ne(searchPdfs.status, "ready"),
          ),
        )
        .returning()
    : await db
        .insert(searchPdfs)
        .values({
          nodeId: file.id,
          workspaceId: file.workspaceId,
          driveId: file.driveId,
          ranges: [],
          ...state,
        })
        .onConflictDoNothing()
        .returning();
  if (claim.length === 0) return true;
  const mine = and(eq(searchPdfs.nodeId, file.id), eq(searchPdfs.attempts, state.attempts));
  const ranges: PdfRange[] = [];
  try {
    if (prior) await removeParts(store, bucket, prior);
    const object = await store.get(bucket, file.objectKey, null);
    if (!object || object.size !== file.sizeBytes) throw new Error("PDF unavailable");
    const bytes =
      object.body instanceof ArrayBuffer
        ? object.body
        : await new Response(object.body).arrayBuffer();
    await splitPdf(bytes, async (range, part) => {
      ranges.push(range);
      // Record each key before writing so interrupted writes and retries can be collected.
      if ((await db.update(searchPdfs).set({ ranges }).where(mine).returning()).length === 0) {
        throw new Error("Lost PDF lease");
      }
      await store.put(bucket, sectionKey(file.id, range), asText(part));
    });
    await db.update(searchPdfs).set({ status: "ready", ranges }).where(mine);
  } catch (error) {
    await db.update(searchPdfs).set({ status: "failed" }).where(mine);
    logFailure(`Search PDF preparation failed (${file.id})`, "error")(error);
  }
  return true;
}

export async function preparePdfs(rows: IndexRow[], now: Date): Promise<void> {
  const store = bucketStore();
  if (!store) return;
  await cleanUp(store, now).catch(logFailure("Search PDF cleanup will retry", "error"));
  const ids = rows
    .filter(
      (r) => r.kind === "drive" && r.signature.startsWith(CONNECTED) && connectedFor(r.workspaceId),
    )
    .map((r) => r.sourceId);
  for (let i = 0; i < ids.length; i += 80) {
    if (await prepareOne(store, ids.slice(i, i + 80), now)) break;
  }
}
