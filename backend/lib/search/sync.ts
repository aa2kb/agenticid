/**
 * The job for connected sources, run every minute by crons/search.ts. It sends
 * application records through the outbox and leaves connected sources on their sync jobs. It
 *   - creates (or updates) the instance of a new index, so no request waits for that,
 *   - follows its sync jobs, marking the index `ready` once a first job completed and recording failures on the registry row,
 *   - stops the scheduled sync of a workspace that left the configured scope.
 *   - prepares page ranges for the drive source, off the upload path.
 * It does nothing unless search runs with Cloudflare.
 */
import { searchIndexes } from "@schema";
import { asc, like } from "void/db";

import { db } from "@/server/database";

import { logFailure } from "../log-failure";
import { searchBackend } from "./backend";
import type { ConnectedRun } from "./follow-index";
import { followRow } from "./follow-row";
import { CONNECTED } from "./index-row";
import type { IndexRow } from "./index-row";
import { preparePdfs } from "./prepare-pdfs";
import { sendRecords } from "./records";
import type { SyncReport } from "./sync-run";

/** Instances looked at or created in one run (each takes a few calls; a Worker invocation allows 1,000). */
const RUN_BATCH = 20;

async function followIndexes(rows: IndexRow[], run: ConnectedRun): Promise<void> {
  let looked = 0;
  for (const row of rows) {
    if (looked >= RUN_BATCH) return;
    if (await followRow(row, run)) looked += 1;
  }
}

/** One run of the job. The report says what it did; `enabled` is false when search runs without Cloudflare. */
export async function runSearchSync(options: { now?: number } = {}): Promise<SyncReport> {
  const now = options.now ?? Date.now();
  const report = { enabled: false, created: 0, ready: 0, failed: 0, synced: 0, stopped: 0 };
  const backend = await searchBackend();
  const { connected } = backend;
  if (!connected) return report;
  report.enabled = true;
  const run = { backend, connected, now, report };
  if (backend.records) await sendRecords(run).catch(logFailure("Record search will retry"));
  const rows = await db
    .select()
    .from(searchIndexes)
    .where(like(searchIndexes.signature, `${CONNECTED}%`))
    .orderBy(asc(searchIndexes.sweptAt), asc(searchIndexes.id));
  const followed = backend.records ? rows.filter((row) => row.kind !== "records") : rows;
  await followIndexes(followed, run);
  await preparePdfs(rows, new Date(now)).catch(logFailure("Search PDF sweep failed", "error"));
  return report;
}
