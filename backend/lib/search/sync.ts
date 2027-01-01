import { searchIndexes } from "@schema";
import { and, asc, eq, like } from "void/db";

import { db } from "@/server/database";

import { logFailure } from "../log-failure";
import { searchBackend } from "./backend";
import { connectedFor } from "./connected-for";
import { CONNECTED } from "./indexes";
import type { IndexRow } from "./indexes";
import { preparePdfs } from "./pdf-job";
/**
 * The job for connected sources , run every minute by crons/search.ts. It sends
 * application records through the outbox and leaves connected sources on their sync jobs. It
 *   - creates (or updates) the instance of a new index, so no request waits for that,
 *   - follows its sync jobs, marking the index `ready` once a first job completed and recording failures on the registry row,
 *   - stops the scheduled sync of a workspace that left the configured scope.
 *   - prepares page ranges for the drive source, off the upload path.
 * It does nothing unless search runs with Cloudflare.
 */
import { sendRecords } from "./records";
import type { IndexSpec, SearchBackend, SyncJob } from "./types";

/** Instances looked at or created in one run (each takes a few calls; a Worker invocation allows 1,000). */
export const RUN_BATCH = 20;
/** A creation or a sync job that failed is tried again after this long, so a service that refuses does not slow every run. */
export const RETRY_MS = 10 * 60_000;
/** How often the sync of a ready index is read for failures. */
export const CHECK_MS = 15 * 60_000;
/** Clocks and whole seconds: a job that started this long before the instance was saved still counts as its sync. */
const SLACK_MS = 5000;

export type SyncReport = {
  enabled: boolean;
  created: number;
  ready: number;
  failed: number;
  synced: number;
  stopped: number;
};

const message = (error: unknown): string =>
  (error instanceof Error ? error.message : String(error)).slice(0, 300);

/** What the job can report about a finished job, in words the registry keeps. */
const problemOf = (job: SyncJob): string =>
  job.endReason
    ? `sync failed: ${job.endReason}`.slice(0, 300)
    : job.failedItems
      ? `${job.failedItems} items could not be indexed`
      : "";

type Connected = SearchBackend & { connected: NonNullable<SearchBackend["connected"]> };

async function step(
  backend: Connected,
  row: IndexRow,
  now: number,
  report: SyncReport,
): Promise<Partial<IndexRow> | null> {
  const looked = row.sweptAt?.getTime() ?? 0;
  if (row.status === "pending") {
    if (row.lastError && now - looked < RETRY_MS) return null;
    await backend.ensure(JSON.parse(row.spec) as IndexSpec);
    report.created += 1;
    return { status: "building", lastError: "", syncedAt: new Date(now) };
  }
  if (row.status === "ready" && now - looked < CHECK_MS) return null;
  const job = await backend.connected.latestSync(row.instance);
  // No job yet, or only one from before the instance last changed: ask for one (Cloudflare accepts one every 30 seconds).
  const stale =
    !job ||
    (row.status === "building" &&
      job.startedAt !== null &&
      job.startedAt < (row.syncedAt?.getTime() ?? 0) - SLACK_MS);
  const retry =
    job !== null && job.endedAt !== null && job.endReason !== "" && now - job.endedAt >= RETRY_MS;
  if (stale || retry) {
    await backend.sync(row.instance);
    report.synced += 1;
    return {};
  }
  if (job.endedAt === null) return {};
  const lastError = problemOf(job);
  if (job.endReason) {
    report.failed += 1;
    return { lastError };
  }
  if (row.status === "building") report.ready += 1;
  return { status: "ready", lastError };
}

export async function runSearchSync(options: { now?: number } = {}): Promise<SyncReport> {
  const now = options.now ?? Date.now();
  const report: SyncReport = {
    enabled: false,
    created: 0,
    ready: 0,
    failed: 0,
    synced: 0,
    stopped: 0,
  };
  const configured = await searchBackend();
  if (!configured.connected) return report;
  const backend = configured as Connected;
  report.enabled = true;
  if (backend.records) {
    await sendRecords(backend, now, report).catch(logFailure("Record search will retry"));
  }
  const rows = await db
    .select()
    .from(searchIndexes)
    .where(like(searchIndexes.signature, `${CONNECTED}%`))
    .orderBy(asc(searchIndexes.sweptAt), asc(searchIndexes.id));
  let looked = 0;
  for (const row of rows) {
    if (looked >= RUN_BATCH) break;
    if (row.kind === "records" && backend.records) continue;
    // A catalog edit while a job is running must win over the old job's result.
    const unchanged = and(
      eq(searchIndexes.id, row.id),
      eq(searchIndexes.instance, row.instance),
      eq(searchIndexes.signature, row.signature),
      eq(searchIndexes.updatedAt, row.updatedAt),
    );
    try {
      if (!connectedFor(row.workspaceId)) {
        looked += 1;
        await backend.connected.pause(row.instance);
        // Without its mark the built-in matcher takes the source over; a return to connected search gets a new instance.
        await db
          .update(searchIndexes)
          .set({
            signature: "",
            spec: "",
            status: "ready",
            lastError: "",
            syncedAt: null,
            sweptAt: null,
            updatedAt: new Date(now),
          })
          .where(unchanged);
        report.stopped += 1;
        continue;
      }
      const change = await step(backend, row, now, report);
      if (!change) continue;
      looked += 1;
      // `updatedAt` stays: it says when the definition changed (indexes.ts throttles the catalog read by it).
      await db
        .update(searchIndexes)
        .set({ ...change, sweptAt: new Date(now), updatedAt: row.updatedAt })
        .where(unchanged);
    } catch (error) {
      looked += 1;
      report.failed += 1;
      console.error("Search could not follow an index", row.instance, error);
      await db
        .update(searchIndexes)
        .set({ lastError: message(error), sweptAt: new Date(now), updatedAt: row.updatedAt })
        .where(unchanged);
    }
  }
  await preparePdfs(rows, new Date(now)).catch(logFailure("Search PDF sweep failed", "error"));
  return report;
}
