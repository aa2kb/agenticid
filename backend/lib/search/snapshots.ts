import type { Collector, LocalDoc } from "./local-doc";
import type { IndexSpec } from "./types";
import { wordSets } from "./word-sets";
import type { WordSets } from "./word-sets";

/** A document with its words, worked out once per snapshot and not once per search. */
type Prepared = { doc: LocalDoc; words: WordSets };
type Snapshot = { docs: Prepared[]; takenAt: number };

/** The documents the built-in matcher keeps of each index. */
export type Snapshots = {
  instances: () => string[];
  has: (instance: string) => boolean;
  /** While paused, every index keeps the snapshot it has. */
  pause: () => void;
  resume: () => void;
  ensure: (spec: IndexSpec) => Promise<void>;
  sync: (instance: string) => Promise<void>;
  /** The documents of an index, read again first when the snapshot is too old. */
  fresh: (instance: string) => Promise<Prepared[]>;
};

/** Keeps a snapshot per index of what `collect` reads, for at most `refreshMs`. */
export function createSnapshots(collect: Collector, refreshMs: number): Snapshots {
  const specs = new Map<string, IndexSpec>();
  const taken = new Map<string, Snapshot>();
  let isPaused = false;
  const takeSnapshot = async (instance: string): Promise<void> => {
    const spec = specs.get(instance);
    if (!spec || isPaused) return;
    const docs = await collect(spec);
    const prepared = docs.map((doc) => ({ doc, words: wordSets(doc.text) }));
    taken.set(instance, { docs: prepared, takenAt: Date.now() });
  };
  const ensure = async (spec: IndexSpec): Promise<void> => {
    const existing = specs.get(spec.instance);
    specs.set(spec.instance, spec);
    if (JSON.stringify(existing) !== JSON.stringify(spec)) await takeSnapshot(spec.instance);
  };
  const fresh = async (instance: string): Promise<Prepared[]> => {
    const takenAt = taken.get(instance)?.takenAt ?? 0;
    if (!isPaused && Date.now() - takenAt >= refreshMs) await takeSnapshot(instance);
    return taken.get(instance)?.docs ?? [];
  };
  return {
    instances: () => [...specs.keys()],
    has: (instance) => specs.has(instance),
    pause: () => {
      isPaused = true;
    },
    resume: () => {
      isPaused = false;
    },
    ensure,
    sync: takeSnapshot,
    fresh,
  };
}
