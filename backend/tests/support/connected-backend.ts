/**
 * A stand-in for Cloudflare AI Search with connected sources: an instance holds nothing until one of its sync jobs completes, and
 * then holds what its source held at that moment. Nothing can be uploaded to it. It matches words like the built-in matcher, keeps a
 * clock the test moves, and, like a bucket source, indexes what is in a drive file and not the file's name.
 */
import { createCollector } from "@/server/search/collect";
import { localBackend } from "@/server/search/local";
import type { IndexSpec, SearchBackend, SyncJob } from "@/server/search/types";

type JobEnd = { endReason?: string; failedItems?: number };

/** The stand-in and the switches a test turns. */
export type ConnectedDouble = SearchBackend & {
  connected: NonNullable<SearchBackend["connected"]>;
  now: number;
  /** The specs of the instances made so far. */
  specs: Map<string, IndexSpec>;
  paused: Set<string>;
  searched: string[];
  /** Ends every running job: the source is read now. With `endReason` the job fails and the instance keeps what it had. */
  finish: (options?: JobEnd) => Promise<void>;
  /** The scheduled sync of every instance that is not paused. */
  scheduled: () => Promise<void>;
  /** Makes `ensure` fail with this message. */
  refuse: string | null;
};

/** The built-in matcher over the real sources, without the name a drive file's text starts with. */
function contentBackend(): SearchBackend {
  return localBackend(async (spec) => {
    const docs = await createCollector()(spec);
    return spec.kind === "drive"
      ? docs.map((doc) => ({ ...doc, text: doc.text.slice(doc.text.indexOf("\n") + 1) }))
      : docs;
  }, Number.MAX_SAFE_INTEGER);
}

type Jobs = Map<string, SyncJob>;

function startJob(double: ConnectedDouble, jobs: Jobs, instance: string): void {
  jobs.set(instance, { startedAt: double.now, endedAt: null, endReason: "", failedItems: 0 });
}

/** How a test moves the jobs on. */
function jobControls(
  double: () => ConnectedDouble,
  jobs: Jobs,
  inner: SearchBackend,
): Pick<ConnectedDouble, "finish" | "scheduled"> {
  const finish = async ({ endReason = "", failedItems = 0 }: JobEnd = {}): Promise<void> => {
    const { now, paused, specs } = double();
    for (const [instance, job] of jobs) {
      if (job.endedAt !== null || paused.has(instance)) continue;
      if (endReason === "") {
        await inner.ensure(specs.get(instance)!);
        await inner.sync(instance);
      }
      jobs.set(instance, { ...job, endedAt: now, endReason, failedItems });
    }
  };
  const scheduled = async (): Promise<void> => {
    const { paused, specs } = double();
    for (const instance of specs.keys()) {
      if (!paused.has(instance)) startJob(double(), jobs, instance);
    }
    await finish();
  };
  return { finish, scheduled };
}

/** A new stand-in with no instances. */
export function connectedBackend(): ConnectedDouble {
  const inner = contentBackend();
  const jobs: Jobs = new Map();
  const double: ConnectedDouble = {
    mode: "cloudflare",
    now: Date.now(),
    specs: new Map(),
    paused: new Set(),
    searched: [],
    refuse: null,
    ensure: async (spec) => {
      if (double.refuse !== null) throw new Error(double.refuse);
      double.specs.set(spec.instance, spec);
      double.paused.delete(spec.instance);
      startJob(double, jobs, spec.instance); // Cloudflare starts a first sync when an instance is made or its source changes
    },
    sync: async (instance) => {
      startJob(double, jobs, instance);
    },
    search: async (input) => {
      double.searched.push(...input.instances);
      return inner.search(input);
    },
    connected: {
      latestSync: async (instance) => jobs.get(instance) ?? null,
      pause: async (instance) => {
        double.paused.add(instance);
      },
    },
    ...jobControls(() => double, jobs, inner),
  };
  return double;
}
