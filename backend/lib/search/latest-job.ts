import type { AiSearchBinding } from "./ai-search-binding";
import type { SyncJob } from "./types";

const PAGE = { page: 1, per_page: 10 };

/** Cloudflare writes job times as "2026-12-16 18:48:18" (UTC). */
function epoch(time: string | undefined): number | null {
  if (!time) return null;
  const at = Date.parse(time.includes("T") ? time : `${time.replace(" ", "T")}Z`);
  return Number.isNaN(at) ? null : at;
}

/** A job that has not started yet has no start time and is the newest. */
const startOf = (job: { started_at?: string }): number =>
  epoch(job.started_at) ?? Number.MAX_SAFE_INTEGER;

/** The newest sync job of an instance, or null when it has had none. */
export async function latestJob(
  binding: AiSearchBinding,
  instance: string,
): Promise<SyncJob | null> {
  const handle = binding.get(instance);
  const listed = await handle.jobs?.list?.(PAGE);
  const newest = (listed?.result ?? []).toSorted((a, b) => startOf(b) - startOf(a))[0];
  if (!newest) return null;
  const stats = await handle.stats?.();
  return {
    startedAt: epoch(newest.started_at),
    endedAt: epoch(newest.ended_at),
    endReason: newest.end_reason ?? "",
    failedItems: stats?.error ?? 0,
  };
}
