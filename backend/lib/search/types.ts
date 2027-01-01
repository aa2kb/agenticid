/**
 * Workspace search: the pieces every part shares . An INDEX is one Cloudflare AI
 * Search instance backed by a connected drive or table, or by the committed records of one workspace. The registry (`search_indexes`) maps a source to its instance. A BACKEND runs the
 * instances: Cloudflare's in production, an in-process matcher for local development and tests.
 */

export type IndexKind = "drive" | "records" | "table";

/** What one instance reads. `instance` is its id inside the environment's namespace. */
export type IndexSpec =
  | { kind: "drive"; instance: string; workspaceId: string; bucket: string }
  | { kind: "records"; instance: string; workspaceId: string; query: string }
  | {
      kind: "table";
      instance: string;
      workspaceId: string;
      d1: string;
      query: string;
      table: string;
      columns: string[];
    };

/** One match as an instance returned it. Nothing here has been checked against the asker's access yet. */
export type RawHit = {
  instance: string;
  /** The item's key: the object key `nodes/<id>` (drive, R2), `<kind>__<id>.md` (records, D1), `<row id>.md` (table, D1). */
  key: string;
  score: number;
  /** The matching chunk. */
  text: string;
  /** Epoch ms of the source item, when the instance knows it. */
  at: number | null;
  metadata: Record<string, string>;
};

export type SearchInput = {
  /** At most MAX_INSTANCES_PER_REQUEST (Cloudflare's limit for one native search). */
  instances: string[];
  query: string;
  limit: number;
  /** Only records of this kind (a native metadata filter); undefined for any. */
  kind?: string;
};

/** One sync job of an instance: Cloudflare reading the connected source. Times are epoch ms; `endedAt` is null while it runs. */
export type SyncJob = {
  startedAt: number | null;
  endedAt: number | null;
  /** Why the job ended without finishing its work; "" when it completed. */
  endReason: string;
  /** Items the instance could not index (too large, unreadable, unsupported). */
  failedItems: number;
};

/** What a backend whose instances read their own connected source (R2 or D1) can also tell and do (sync.ts). */
export type ConnectedSources = {
  /** The newest sync job of an instance, or null when it has had none. */
  latestSync: (instance: string) => Promise<SyncJob | null>;
  /** Stops the instance's scheduled sync and leaves its index as it is. An instance that does not exist counts as stopped. */
  pause: (instance: string) => Promise<void>;
};

export type RecordItem = { id: string; key: string; status: string };
export type RecordItems = {
  upload: (
    name: string,
    text: string,
    options: { metadata: Record<string, string> },
  ) => Promise<{ id: string; key: string }>;
  delete: (id: string) => Promise<unknown>;
  get: (id: string) => { info: () => Promise<RecordItem> };
  list: (options: {
    page: number;
    per_page: number;
    source: string;
  }) => Promise<{ result: RecordItem[] }>;
};

export type SearchBackend = {
  readonly mode: "cloudflare" | "local";
  /** Built-in item storage is only for the application records of that workspace. */
  records?: (instance: string) => RecordItems;
  readonly connected?: ConnectedSources;
  /** Creates the instance, or updates it when its source query changed. Safe to repeat. */
  ensure: (spec: IndexSpec) => Promise<void>;
  /** Asks for a new sync; it finishes later (minutes in Cloudflare). */
  sync: (instance: string) => Promise<void>;
  search: (input: SearchInput) => Promise<RawHit[]>;
  /** Whether this backend still knows the instance (the local one forgets them when the process restarts). Cloudflare keeps them. */
  has?: (instance: string) => boolean;
};

/** Cloudflare AI Search: one native search request may name at most this many instances. */
export const MAX_INSTANCES_PER_REQUEST = 10;
/** Cloudflare AI Search: the most results one instance-search returns. */
export const MAX_RESULTS_PER_REQUEST = 50;
/** The most matches kept per search (all batches merged); deeper pages are not offered. */
export const MAX_WINDOW = 100;

/** The field types whose text is indexed AND may be shown in an excerpt. The same list decides both, so a field is never matched without being showable. */
export const SEARCHABLE_FIELD_TYPES = ["short_text", "long_text", "email", "phone", "url"] as const;
