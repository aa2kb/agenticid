import type { IndexSpec } from "./types";

/** The sync interval, in seconds: the lag between a change and the next scheduled index (Cloudflare's minimum is 900). */
export const SYNC_INTERVAL_SECONDS = 900;

/** A scanned PDF or a picture of text has no text to read without OCR. */
const DRIVE_INDEXING = { use_ocr: true };
const RECORD_FIELDS = ["kind", "updated", "revision"];

type Definition = Record<string, unknown>;

/** What an instance reads and how. An instance keeps `source` for life; `reading` can be changed later. */
export function instanceDefinition(
  spec: IndexSpec,
  tokenId: string,
): { source: Definition; reading: Definition } {
  const schedule = { sync_interval: SYNC_INTERVAL_SECONDS, token_id: tokenId };
  if (spec.kind === "drive") {
    return {
      source: { type: "r2", source: spec.bucket },
      reading: {
        ...schedule,
        source_params: { exclude_items: ["**/.keep"] },
        indexing_options: DRIVE_INDEXING,
      },
    };
  }
  if (spec.kind === "table") {
    return {
      source: { type: "d1", source: spec.d1 },
      reading: {
        ...schedule,
        source_params: { d1: { query: spec.query, template: "labelled" } },
      },
    };
  }
  const fields = RECORD_FIELDS.map((name) => ({ field_name: name, data_type: "text" }));
  return { source: {}, reading: { custom_metadata: fields } };
}
