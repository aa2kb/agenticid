import type { RecordItems } from "./types";

/** One matching piece of an item, as Cloudflare answers it. */
type Chunk = {
  instance_id?: string;
  score?: number;
  text?: string;
  item?: { key?: string; timestamp?: number; metadata?: Record<string, unknown> };
};
/** The answer to one native search. Some instances may fail while others answer. */
export type AiSearchResponse = { chunks?: Chunk[]; errors?: unknown[] };

/** One sync job, with its times as "2026-12-16 18:48:18" (UTC). */
type Job = { started_at?: string; ended_at?: string; end_reason?: string | null };

type Instance = {
  items?: RecordItems;
  update?: (options: Record<string, unknown>) => Promise<unknown>;
  jobs?: {
    create: (options?: Record<string, unknown>) => Promise<unknown>;
    list?: (options?: { page?: number; per_page?: number }) => Promise<{ result?: Job[] }>;
  };
  stats?: () => Promise<{ error?: number }>;
};

/** The part of the AI Search namespace binding that search uses. */
export type AiSearchBinding = {
  create: (options: Record<string, unknown>) => Promise<unknown>;
  get: (id: string) => Instance;
  search: (options: Record<string, unknown>) => Promise<AiSearchResponse>;
};
