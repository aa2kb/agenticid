import type { SearchBackend } from "./types";

/** What one run of the background job did. */
export type SyncReport = {
  enabled: boolean;
  created: number;
  ready: number;
  failed: number;
  synced: number;
  stopped: number;
};

/** One run of the background job. Every part of it counts its work in `report`. */
export type SyncRun = {
  readonly backend: SearchBackend;
  readonly now: number;
  readonly report: SyncReport;
};
