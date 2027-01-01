/** What the local backend indexes: the same sources a Cloudflare instance reads, read straight from the app's own stores. */
import { driveDocs } from "./drive-docs";
import { createFileTextReader } from "./file-text";
import type { Collector } from "./local-doc";
import { recordDocs } from "./record-docs";
import { tableDocs } from "./table-docs";

/**
 * The built-in matcher's cap, per index: a drive keeps its newest 2,000 files, a table its newest 2,000 rows, and the workspace
 * records their newest 2,000 of each kind (so a large mailbox never pushes tasks out). Older items beyond a cap are not found
 * until newer ones are removed; nothing fails and nothing is shown that the asker may not open. A log line says when a cap is hit.
 */
const DEFAULT_MAX_DOCS = 2000;

/** Reads the sources for one built-in matcher, which owns the collector and the text it keeps. Tests lower the cap. */
export function createCollector(maxDocs: number = DEFAULT_MAX_DOCS): Collector {
  const collecting = { maxDocs, textReader: createFileTextReader() };
  return async (spec) => {
    if (spec.kind === "drive") return driveDocs(spec, collecting);
    return spec.kind === "records" ? recordDocs(spec, maxDocs) : tableDocs(spec, maxDocs);
  };
}
