import { meaning, tokens } from "./text";
/**
 * The local backend: the same interface as Cloudflare AI Search, run in the Worker's own memory. Local development, the
 * preview and the tests use it, so the permission code is exercised end to end without a Cloudflare account. It matches
 * words (with simple stems) and a small list of near-synonyms; Cloudflare's hybrid search does real meaning matching in
 * production. A sync copies the documents of an index at that moment, so a stale index (the lag between a change and the next
 * sync) can be reproduced: a test syncs, changes access, and searches again.
 */
import { MAX_INSTANCES_PER_REQUEST } from "./types";
import type { IndexSpec, RawHit, SearchBackend, SearchInput } from "./types";

type Prepared = { doc: LocalDoc; exact: Set<string>; near: Set<string> };
export type LocalDoc = {
  key: string;
  text: string;
  at: number | null;
  metadata: Record<string, string>;
};
export type Collector = (spec: IndexSpec) => Promise<LocalDoc[]>;

export type LocalBackend = SearchBackend & {
  /** The instances created so far, for tests. */
  instances(): string[];
  /** Makes `sync` do nothing until `resume`: the index keeps what it had (a slow reindex). */
  pause(): void;
  resume(): void;
  /** How many native requests were made and how many instances each named, for the 10-instance limit. */
  calls: { instances: number }[];
};

/** How old a local snapshot may get before a search takes a new one (Cloudflare's own sync interval is at least 15 minutes). */
export const LOCAL_REFRESH_MS = 20_000;

export function localBackend(collect: Collector, refreshMs = LOCAL_REFRESH_MS): LocalBackend {
  const specs = new Map<string, IndexSpec>();
  const docs = new Map<string, Prepared[]>();
  const taken = new Map<string, number>();
  let paused = false;
  const calls: { instances: number }[] = [];

  const sync = async (instance: string): Promise<void> => {
    const spec = specs.get(instance);
    if (!spec || paused) return;
    // Words are worked out once per snapshot, not once per search.
    docs.set(
      instance,
      (await collect(spec)).map((doc) => {
        const own = tokens(doc.text);
        return { doc, exact: new Set(own), near: new Set(own.map(meaning)) };
      }),
    );
    taken.set(instance, Date.now());
  };

  return {
    mode: "local",
    calls,
    instances: () => [...specs.keys()],
    has: (instance) => specs.has(instance),
    pause: () => {
      paused = true;
    },
    resume: () => {
      paused = false;
    },
    async ensure(spec) {
      const existing = specs.get(spec.instance);
      specs.set(spec.instance, spec);
      if (!existing || JSON.stringify(existing) !== JSON.stringify(spec)) await sync(spec.instance);
    },
    sync,
    async search(input: SearchInput): Promise<RawHit[]> {
      if (input.instances.length > MAX_INSTANCES_PER_REQUEST) {
        throw new Error(`A search names at most ${MAX_INSTANCES_PER_REQUEST} instances`);
      }
      calls.push({ instances: input.instances.length });
      const words = [...new Set(tokens(input.query))];
      if (words.length === 0) return [];
      const hits: RawHit[] = [];
      for (const instance of input.instances) {
        if (!paused && Date.now() - (taken.get(instance) ?? 0) >= refreshMs) await sync(instance);
        for (const { doc, exact, near } of docs.get(instance) ?? []) {
          if (input.kind && doc.metadata.kind !== input.kind) continue;
          let score = 0;
          for (const w of words) score += exact.has(w) ? 1 : near.has(meaning(w)) ? 0.5 : 0;
          if (score > 0) {
            hits.push({
              instance,
              key: doc.key,
              score: score / words.length,
              text: doc.text,
              at: doc.at,
              metadata: doc.metadata,
            });
          }
        }
      }
      return hits
        .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key))
        .slice(0, input.limit);
    },
  };
}
