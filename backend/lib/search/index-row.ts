import type { searchIndexes } from "@schema";

import type { IndexSpec } from "./types";

/** One row of the registry of search indexes (`search_indexes`). */
export type IndexRow = typeof searchIndexes.$inferSelect;

/** What one index is made for, and the definition its instance gets. */
export type IndexSource = {
  workspaceId: string;
  kind: IndexRow["kind"];
  sourceId: string;
  /** Changes when the instance must read something else. */
  signature: string;
  specFor: (instance: string) => IndexSpec;
};

/** The mark of an index that Cloudflare fills from its connected source: `src-<what it reads>`. */
export const CONNECTED = "src-";
/** The mark of a records index that the background job fills itself. */
export const RECORDS = "push-records-v2";
