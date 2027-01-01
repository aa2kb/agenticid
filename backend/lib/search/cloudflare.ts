/**
 * Cloudflare AI Search through the Worker's namespace binding (`AI_SEARCH`, one namespace per environment). Drive and table instances read a
 * connected source itself (a drive's R2 bucket, or a query on D1) with a service token registered in AI Search, and keeps itself
 * current with its own sync jobs. Records use the Items API after commit. Instances are created and updated at run time; the instance ids are generated here and never come from a caller. A native search request
 * names at most 10 instances (types.ts); the engine batches.
 */
import { ApiProblem } from "../api/problem";
import { MAX_INSTANCES_PER_REQUEST, MAX_RESULTS_PER_REQUEST } from "./types";
import type { IndexSpec, RecordItems, RawHit, SearchBackend, SearchInput, SyncJob } from "./types";

type Chunk = {
  instance_id?: string;
  score?: number;
  text?: string;
  item?: { key?: string; timestamp?: number; metadata?: Record<string, unknown> };
};
type SearchResponse = { chunks?: Chunk[]; errors?: unknown[] };

type Job = { started_at?: string; ended_at?: string; end_reason?: string | null };

/** The part of the namespace binding this file uses. */
export type AiSearchBinding = {
  create(options: Record<string, unknown>): Promise<unknown>;
  get(id: string): {
    items?: RecordItems;
    update?(options: Record<string, unknown>): Promise<unknown>;
    jobs?: {
      create(options?: Record<string, unknown>): Promise<unknown>;
      list?(options?: { page?: number; per_page?: number }): Promise<{ result?: Job[] }>;
    };
    stats?(): Promise<{ error?: number }>;
  };
  search(options: Record<string, unknown>): Promise<SearchResponse>;
};

/** The sync interval, in seconds: the lag between a change and the next scheduled index (Cloudflare's minimum is 900). */
export const SYNC_INTERVAL_SECONDS = 900;

const exists = (error: unknown): boolean =>
  /already exists|conflict|duplicate|409/i.test(
    error instanceof Error ? error.message : String(error),
  );

/** A scanned PDF or a picture of text has no text to read without OCR. */
const DRIVE_INDEXING = { use_ocr: true };

function definition(spec: IndexSpec, options: { tokenId: string }): Record<string, unknown> {
  const base = { sync_interval: SYNC_INTERVAL_SECONDS, token_id: options.tokenId };
  if (spec.kind === "drive") {
    return {
      ...base,
      type: "r2",
      source: spec.bucket,
      source_params: { exclude_items: ["**/.keep"] },
      indexing_options: DRIVE_INDEXING,
    };
  }
  if (spec.kind === "records") {
    return {
      custom_metadata: ["kind", "updated", "revision"].map((field_name) => ({
        field_name,
        data_type: "text",
      })),
    };
  }
  const source = spec.d1;
  return {
    ...base,
    type: "d1",
    source,
    source_params: { d1: { query: spec.query, template: "labelled" } },
  };
}

/**
 * The least similarity a chunk needs to be returned (Cloudflare's default). Measured 2026-12-16 on seven synthetic PDFs: the right
 * document scored 0.44 to 0.66 for questions that used other words, and one unrelated question scored up to 0.46. A stricter
 * threshold hid most right answers. Tune it against real workspaces.
 */
export const MATCH_THRESHOLD = 0.4;

async function searchVia(binding: AiSearchBinding, input: SearchInput): Promise<RawHit[]> {
  if (input.instances.length > MAX_INSTANCES_PER_REQUEST) {
    throw new Error(`A search names at most ${MAX_INSTANCES_PER_REQUEST} instances`);
  }
  let out: SearchResponse;
  try {
    out = await binding.search({
      query: input.query,
      ai_search_options: {
        instance_ids: input.instances,
        retrieval: {
          retrieval_type: "hybrid",
          match_threshold: MATCH_THRESHOLD,
          max_num_results: Math.min(input.limit, MAX_RESULTS_PER_REQUEST),
          ...(input.kind ? { filters: { kind: input.kind } } : {}),
        },
      },
    });
  } catch (error) {
    console.error("AI Search failed", error);
    throw new ApiProblem(503, "search_unavailable", "Search is not available right now. Try again");
  }
  if (out.errors?.length && !out.chunks?.length) {
    console.error("AI Search answered with errors", out.errors);
    throw new ApiProblem(503, "search_unavailable", "Search is not available right now. Try again");
  }
  return (out.chunks ?? []).flatMap((c) => {
    const key = c.item?.key;
    if (!c.instance_id || !key) return [];
    const metadata = Object.fromEntries(
      Object.entries(c.item?.metadata ?? {}).map(([k, v]) => [k, String(v)]),
    );
    return [
      {
        instance: c.instance_id,
        key,
        score: c.score ?? 0,
        text: c.text ?? "",
        at: typeof c.item?.timestamp === "number" ? c.item.timestamp : null,
        metadata,
      },
    ];
  });
}

/** Cloudflare writes job times as "2026-12-16 18:48:18" (UTC). */
const epoch = (time: string | undefined): number | null => {
  if (!time) return null;
  const at = Date.parse(time.includes("T") ? time : `${time.replace(" ", "T")}Z`);
  return Number.isNaN(at) ? null : at;
};

const gone = (error: unknown): boolean =>
  /not.?found|7002|404/i.test(error instanceof Error ? error.message : String(error));

export function cloudflareBackend(
  binding: AiSearchBinding,
  options: { tokenId: string },
): SearchBackend {
  return {
    mode: "cloudflare",
    records(instance) {
      const items = binding.get(instance).items;
      if (!items) throw new Error("Search item storage unavailable");
      return items;
    },
    async ensure(spec) {
      const body = definition(spec, options);
      try {
        await binding.create({ id: spec.instance, ...body });
      } catch (error) {
        if (!exists(error)) throw error;
        if (spec.kind === "records") return; // Retry after a successful creation with a lost acknowledgement.
        const instance = binding.get(spec.instance);
        if (!instance.update) throw error;
        // An instance keeps its source; only how it reads it can change.
        const { type: _type, source: _source, ...rest } = body;
        await instance.update({ ...rest, paused: false });
      }
    },
    async sync(instance) {
      await binding.get(instance).jobs?.create({});
    },
    connected: {
      async latestSync(instance): Promise<SyncJob | null> {
        const handle = binding.get(instance);
        const jobs = (await handle.jobs?.list?.({ page: 1, per_page: 10 }))?.result ?? [];
        // A job that has not started yet has no start time and is the newest.
        const newest = [...jobs].sort(
          (a, b) =>
            (epoch(b.started_at) ?? Number.MAX_SAFE_INTEGER) -
            (epoch(a.started_at) ?? Number.MAX_SAFE_INTEGER),
        )[0];
        if (!newest) return null;
        const failedItems = (await handle.stats?.())?.error ?? 0;
        return {
          startedAt: epoch(newest.started_at),
          endedAt: epoch(newest.ended_at),
          endReason: newest.end_reason ?? "",
          failedItems,
        };
      },
      async pause(instance) {
        try {
          await binding.get(instance).update?.({ paused: true });
        } catch (error) {
          if (!gone(error)) throw error;
        }
      },
    },
    search: (input) => searchVia(binding, input),
  };
}
