/**
 * A stand-in for Cloudflare AI Search with connected sources: an instance holds nothing until one of its sync jobs completes, and
 * then holds what its source held at that moment. Nothing can be uploaded to it. It matches words like the built-in matcher, keeps a
 * clock the test moves, and, like a bucket source, indexes what is in a drive file and not the file's name.
 */
import { createCollector } from "@/server/search/collect";
import { localBackend } from "@/server/search/local";
import type { IndexSpec, SearchBackend, SyncJob } from "@/server/search/types";

export type ConnectedDouble = SearchBackend & {
  connected: NonNullable<SearchBackend["connected"]>;
  now: number;
  /** The specs of the instances made so far. */
  specs: Map<string, IndexSpec>;
  paused: Set<string>;
  searched: string[];
  /** Ends every running job: the source is read now. With `endReason` the job fails and the instance keeps what it had. */
  finish(options?: { endReason?: string; failedItems?: number }): Promise<void>;
  /** The scheduled sync of every instance that is not paused. */
  scheduled(): Promise<void>;
  /** Makes `ensure` fail with this message. */
  refuse: string | null;
};

export function connectedBackend(): ConnectedDouble {
  const inner = localBackend(async (spec) => {
    const docs = await createCollector()(spec);
    return spec.kind === "drive"
      ? docs.map((d) => ({ ...d, text: d.text.slice(d.text.indexOf("\n") + 1) }))
      : docs;
  }, Number.MAX_SAFE_INTEGER);
  const specs = new Map<string, IndexSpec>();
  const jobs = new Map<string, SyncJob>();
  const start = (instance: string): Map<string, SyncJob> =>
    jobs.set(instance, { startedAt: double.now, endedAt: null, endReason: "", failedItems: 0 });
  const double: ConnectedDouble = {
    mode: "cloudflare",
    now: Date.now(),
    specs,
    paused: new Set(),
    searched: [],
    refuse: null,
    async ensure(spec) {
      if (double.refuse) throw new Error(double.refuse);
      specs.set(spec.instance, spec);
      double.paused.delete(spec.instance);
      start(spec.instance); // Cloudflare starts a first sync when an instance is made or its source changes
    },
    async sync(instance) {
      start(instance);
    },
    async search(input) {
      double.searched.push(...input.instances);
      return inner.search(input);
    },
    connected: {
      async latestSync(instance) {
        return jobs.get(instance) ?? null;
      },
      async pause(instance) {
        double.paused.add(instance);
      },
    },
    async finish(options = {}) {
      for (const [instance, job] of jobs) {
        if (job.endedAt !== null || double.paused.has(instance)) continue;
        if (!options.endReason) {
          await inner.ensure(specs.get(instance)!);
          await inner.sync(instance);
        }
        jobs.set(instance, {
          ...job,
          endedAt: double.now,
          endReason: options.endReason ?? "",
          failedItems: options.failedItems ?? 0,
        });
      }
    },
    async scheduled() {
      for (const instance of specs.keys()) if (!double.paused.has(instance)) start(instance);
      await double.finish();
    },
  };
  return double;
}
