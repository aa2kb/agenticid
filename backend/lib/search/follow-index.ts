import type { IndexRow } from "./index-row";
import { readIndexSpec } from "./index-spec";
import type { SyncRun } from "./sync-run";
import type { ConnectedSources, SyncJob } from "./types";

const MINUTE_MS = 60_000;
/** A creation or a sync job that failed is tried again after this long, so a service that refuses does not slow every run. */
export const RETRY_MS = 10 * MINUTE_MS;
const CHECK_MINUTES = 15;
/** How often the sync of a ready index is read for failures. */
export const CHECK_MS = CHECK_MINUTES * MINUTE_MS;
/** Clocks and whole seconds: a job that started this long before the instance was saved still counts as its sync. */
const SLACK_MS = 5000;
/** The registry keeps at most this much of a problem. */
const PROBLEM_LENGTH = 300;

/** A run with a backend whose instances read their own source. */
export type ConnectedRun = SyncRun & { readonly connected: ConnectedSources };
type Change = Partial<IndexRow>;

/** What the job can report about a finished job, in words the registry keeps. */
function problemOf(job: SyncJob): string {
  if (job.endReason) return `sync failed: ${job.endReason}`.slice(0, PROBLEM_LENGTH);
  return job.failedItems ? `${job.failedItems} items could not be indexed` : "";
}

/** True for a job from before the instance last changed. */
const isStale = (row: IndexRow, job: SyncJob): boolean =>
  row.status === "building" &&
  job.startedAt !== null &&
  job.startedAt < (row.syncedAt?.getTime() ?? 0) - SLACK_MS;

const isRetryDue = (job: SyncJob, now: number): boolean =>
  job.endedAt !== null && job.endReason !== "" && now - job.endedAt >= RETRY_MS;

async function createInstance(row: IndexRow, { backend, now, report }: SyncRun): Promise<Change> {
  await backend.ensure(readIndexSpec(row.spec));
  report.created += 1;
  return { status: "building", lastError: "", syncedAt: new Date(now) };
}

async function readJob(row: IndexRow, run: ConnectedRun): Promise<Change> {
  const { backend, connected, now, report } = run;
  const job = await connected.latestSync(row.instance);
  // No job yet, or only one from before the instance last changed: ask for one (Cloudflare accepts one every 30 seconds).
  if (!job || isStale(row, job) || isRetryDue(job, now)) {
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

/** Takes one index a step further, and returns what to write on its registry row, or null when it is not its turn yet. */
export async function followIndex(row: IndexRow, run: ConnectedRun): Promise<Change | null> {
  const sinceLooked = run.now - (row.sweptAt?.getTime() ?? 0);
  if (row.status === "pending") {
    return row.lastError && sinceLooked < RETRY_MS ? null : createInstance(row, run);
  }
  return row.status === "ready" && sinceLooked < CHECK_MS ? null : readJob(row, run);
}
