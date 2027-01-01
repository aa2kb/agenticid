/**
 * The local backend: the same interface as Cloudflare AI Search, run in the Worker's own memory. Local development, the
 * preview and the tests use it, so the permission code is exercised end to end without a Cloudflare account. It matches
 * words (with simple stems) and a small list of near-synonyms; Cloudflare's hybrid search does real meaning matching in
 * production. A sync copies the documents of an index at that moment, so a stale index (the lag between a change and the next
 * sync) can be reproduced: a test syncs, changes access, and searches again.
 */
import type { Collector } from "./local-doc";
import { createSnapshots } from "./snapshots";
import type { Snapshots } from "./snapshots";
import { tokens } from "./tokens";
import { MAX_INSTANCES_PER_REQUEST } from "./types";
import type { RawHit, SearchBackend, SearchInput } from "./types";
import { wordScore } from "./word-score";

/** The built-in matcher, with what the tests need to steer it. */
export type LocalBackend = SearchBackend & {
  /** The instances created so far, for tests. */
  instances: () => string[];
  /** Makes `sync` do nothing until `resume`: the index keeps what it had (a slow reindex). */
  pause: () => void;
  resume: () => void;
  has: (instance: string) => boolean;
  /** How many native requests were made and how many instances each named, for the 10-instance limit. */
  calls: { instances: number }[];
};

/** How old a local snapshot may get before a search takes a new one (Cloudflare's own sync interval is at least 15 minutes). */
const LOCAL_REFRESH_MS = 20_000;

async function matches(snapshots: Snapshots, input: SearchInput): Promise<RawHit[]> {
  const words = [...new Set(tokens(input.query))];
  if (words.length === 0) return [];
  const hits: RawHit[] = [];
  for (const instance of input.instances) {
    const docs = await snapshots.fresh(instance);
    for (const { doc, words: own } of docs) {
      const score = input.kind && doc.metadata.kind !== input.kind ? 0 : wordScore(own, words);
      if (score > 0) hits.push({ ...doc, instance, score });
    }
  }
  return hits
    .toSorted((a, b) => b.score - a.score || a.key.localeCompare(b.key))
    .slice(0, input.limit);
}

/** A matcher over what `collect` reads. Tests pass how old a snapshot may get. */
export function localBackend(
  collect: Collector,
  refreshMs: number = LOCAL_REFRESH_MS,
): LocalBackend {
  const snapshots = createSnapshots(collect, refreshMs);
  const calls: { instances: number }[] = [];
  return {
    mode: "local",
    calls,
    instances: snapshots.instances,
    has: snapshots.has,
    pause: snapshots.pause,
    resume: snapshots.resume,
    ensure: snapshots.ensure,
    sync: snapshots.sync,
    search: async (input) => {
      if (input.instances.length > MAX_INSTANCES_PER_REQUEST) {
        throw new Error(`A search names at most ${MAX_INSTANCES_PER_REQUEST} instances`);
      }
      calls.push({ instances: input.instances.length });
      return matches(snapshots, input);
    },
  };
}
