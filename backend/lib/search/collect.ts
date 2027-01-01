/** What the local backend indexes: the same sources a Cloudflare instance reads, read straight from the app's own stores. */
import { driveBuckets, driveNodes } from "@schema";
import { and, asc, desc, eq, sql } from "void/db";

import { db } from "@/server/database";

import { databaseStore } from "../databases/current-store";
import { bucketStore } from "../drive/current-store";
import { createFileTextReader } from "./file-text";
import type { FileTextReader } from "./file-text";
import type { Collector, LocalDoc } from "./local";
import type { IndexSpec } from "./types";

/**
 * The built-in matcher's cap, per index: a drive keeps its newest 2,000 files, a table its newest 2,000 rows, and the workspace
 * records their newest 2,000 of each kind (so a large mailbox never pushes tasks out). Older items beyond a cap are not found
 * until newer ones are removed; nothing fails and nothing is shown that the asker may not open. A log line says when a cap is hit.
 */
export const DEFAULT_MAX_DOCS = 2000;
const capped = (what: string, found: number, maxDocs: number): void => {
  if (found >= maxDocs) {
    console.warn(
      `Search: the ${what} index reached its cap of ${maxDocs}; older items are not searchable`,
    );
  }
};
/** What one collector keeps between its reads. */
type Collecting = {
  /** The cap per index. */
  readonly maxDocs: number;
  readonly textReader: FileTextReader;
};

async function driveDocs(
  spec: Extract<IndexSpec, { kind: "drive" }>,
  { maxDocs, textReader }: Collecting,
): Promise<LocalDoc[]> {
  const store = bucketStore();
  if (!store) return [];
  const [bucket] = await db
    .select({ driveId: driveBuckets.driveId })
    .from(driveBuckets)
    .where(
      and(
        eq(driveBuckets.workspaceId, spec.workspaceId),
        eq(driveBuckets.physicalName, spec.bucket),
      ),
    )
    .limit(1);
  if (!bucket) return [];
  const files = await db
    .select()
    .from(driveNodes)
    .where(
      and(
        eq(driveNodes.workspaceId, spec.workspaceId),
        eq(driveNodes.driveId, bucket.driveId),
        eq(driveNodes.kind, "file"),
      ),
    )
    .orderBy(desc(driveNodes.updatedAt), asc(driveNodes.id))
    .limit(maxDocs);
  capped("drive", files.length, maxDocs);
  const out: LocalDoc[] = [];
  const textOf = textReader(store, spec.bucket);
  for (const f of files) {
    // The file's name is always indexed; its text only when there is any to read (newest files first).
    const body = await textOf(f);
    out.push({
      key: f.objectKey ?? `nodes/${f.id}`,
      text: `${f.name}\n${body}`,
      at: f.updatedAt.getTime(),
      metadata: { kind: "file" },
    });
  }
  return out;
}

async function recordDocs(
  spec: Extract<IndexSpec, { kind: "records" }>,
  maxDocs: number,
): Promise<LocalDoc[]> {
  // The driver answers rows as objects (D1) or as value lists in column order (the test database): read both.
  const raw = (
    await db.execute(
      sql`SELECT id, kind, title, content, updated_at FROM (SELECT *, ROW_NUMBER() OVER (PARTITION BY kind ORDER BY updated_at DESC, id) AS n FROM (SELECT * FROM search_records UNION ALL SELECT * FROM search_database_records) AS records WHERE workspace_id = ${spec.workspaceId}) AS ranked WHERE n <= ${maxDocs}`,
    )
  ).rows;
  capped(
    "workspace records",
    Math.max(
      0,
      ...Object.values(
        raw.reduce<Record<string, number>>((n, r) => {
          const kind = String(Array.isArray(r) ? r[1] : r.kind);
          n[kind] = (n[kind] ?? 0) + 1;
          return n;
        }, {}),
      ),
    ),
    maxDocs,
  );
  const rows = raw.map((r) => {
    const [id, kind, title, content, updatedAt] = Array.isArray(r)
      ? r
      : (["id", "kind", "title", "content", "updated_at"] as const).map((k) => r[k]);
    return {
      id: String(id),
      kind: String(kind),
      title: String(title ?? ""),
      content: String(content ?? ""),
      updated_at: Number(updatedAt),
    };
  });
  return rows.map((r) => ({
    key: `${r.id}.md`,
    text: `${r.title}\n${r.content}`,
    at: r.updated_at || null,
    metadata: { kind: r.kind },
  }));
}

async function tableDocs(
  spec: Extract<IndexSpec, { kind: "table" }>,
  maxDocs: number,
): Promise<LocalDoc[]> {
  const store = databaseStore();
  if (!store) return [];
  const [rows] = await store.batch(spec.d1, [
    { sql: `SELECT * FROM (${spec.query}) ORDER BY meta_updated DESC, id LIMIT ${maxDocs}` },
  ]);
  capped("table", rows?.length ?? 0, maxDocs);
  return (rows ?? []).map((r) => ({
    key: `${r.id}.md`,
    text: `${r.title ?? ""}\n${r.content ?? ""}`,
    at: r.meta_updated === undefined || r.meta_updated === null ? null : Number(r.meta_updated),
    metadata: { kind: "row" },
  }));
}

/** Reads the sources for one built-in matcher, which owns the collector and the text it keeps. Tests lower the cap. */
export function createCollector(maxDocs: number = DEFAULT_MAX_DOCS): Collector {
  const collecting: Collecting = { maxDocs, textReader: createFileTextReader() };
  return (spec) => {
    if (spec.kind === "drive") return driveDocs(spec, collecting);
    return spec.kind === "records" ? recordDocs(spec, maxDocs) : tableDocs(spec, maxDocs);
  };
}
