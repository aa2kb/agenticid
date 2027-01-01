import type { SearchBatch } from "./search-batches";
import { MAX_RESULTS_PER_REQUEST, MAX_WINDOW } from "./types";
import type { RawHit } from "./types";

const LIMIT = Math.min(MAX_WINDOW, MAX_RESULTS_PER_REQUEST);

type NativeHits = { hits: RawHit[]; aiMs: number };

async function batchHits({ instances, on, kind }: SearchBatch, query: string): Promise<NativeHits> {
  const start = Date.now();
  const hits = await on.search({ instances, query, limit: LIMIT, ...(kind ? { kind } : {}) });
  return { hits, aiMs: on.mode === "cloudflare" ? Date.now() - start : 0 };
}

/** Every match of every batch. These calls overlap: `aiMs` is the critical path, never the sum or any search content. */
export async function nativeSearch(batches: SearchBatch[], query: string): Promise<NativeHits> {
  const answers = await Promise.all(batches.map(async (batch) => batchHits(batch, query)));
  return {
    hits: answers.flatMap((answer) => answer.hits),
    aiMs: Math.max(0, ...answers.map((answer) => answer.aiMs)),
  };
}
