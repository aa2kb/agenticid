import { CONNECTED, RECORDS } from "./index-row";
import type { IndexRow } from "./index-row";
import type { SearchBackend } from "./types";

function isFilled(row: IndexRow, backend: SearchBackend): boolean {
  if (row.kind === "records" && backend.records) return row.signature === RECORDS;
  return !backend.connected || row.signature.startsWith(CONNECTED);
}

/** Whether an index's matches come from the configured backend. Until Cloudflare's first sync of it has completed they come from the built-in matcher. */
export const isServed = (row: IndexRow, backend: SearchBackend): boolean =>
  row.status === "ready" && isFilled(row, backend);
