/** What the local backend indexes: the same sources a Cloudflare instance reads, read straight from the app's own stores. */
import { driveBuckets, driveNodes } from "@schema";
import { and, asc, desc, eq, sql } from "void/db";

import { db } from "@/server/database";

import { databaseStore } from "../databases/store";
import { bucketStore } from "../drive/store";
import type { LocalDoc } from "./local";
import type { IndexSpec } from "./types";

/**
 * The built-in matcher's cap, per index: a drive keeps its newest 2,000 files, a table its newest 2,000 rows, and the workspace
 * records their newest 2,000 of each kind (so a large mailbox never pushes tasks out). Older items beyond a cap are not found
 * until newer ones are removed; nothing fails and nothing is shown that the asker may not open. A log line says when a cap is hit.
 */
export const DEFAULT_MAX_DOCS = 2000;
let maxDocs = DEFAULT_MAX_DOCS;
/** Tests lower the cap; call with no argument to restore it. */
export const setMaxDocs = (n?: number) => {
  maxDocs = n ?? DEFAULT_MAX_DOCS;
};
/** A Worker request may make at most 1,000 subrequests (R2 reads count), so a sync reads the text of at most this many files. */
export const MAX_BODY_READS = 150;
export const MAX_FILE_BYTES = 256 * 1024;
const capped = (what: string, found: number) => {
  if (found >= maxDocs) {
    console.warn(
      `Search: the ${what} index reached its cap of ${maxDocs}; older items are not searchable`,
    );
  }
};
export const TEXTUAL =
  /^(text\/|application\/(json|xml|x-yaml|yaml|csv)|application\/.*\+(json|xml))/;

/** Text already read, by object: an object key is written once, so a refresh re-reads only new files. */
const bodies = new Map<string, string>();
const BODY_CACHE_MAX = 2000;

export const decode = async (body: ReadableStream | ArrayBuffer): Promise<string> =>
  body instanceof ArrayBuffer ? new TextDecoder().decode(body) : await new Response(body).text();

async function driveDocs(spec: Extract<IndexSpec, { kind: "drive" }>): Promise<LocalDoc[]> {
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
  capped("drive", files.length);
  const out: LocalDoc[] = [];
  let reads = 0;
  for (const f of files) {
    // The file's name is always indexed; its text only when it is a text file of a size worth reading (newest files first, up to MAX_BODY_READS new reads).
    let body = "";
    if (f.objectKey && TEXTUAL.test(f.contentType ?? "") && (f.sizeBytes ?? 0) <= MAX_FILE_BYTES) {
      const memo = `${spec.bucket}/${f.objectKey}`;
      const known = bodies.get(memo);
      if (known !== undefined) body = known;
      else if (reads < MAX_BODY_READS) {
        reads += 1;
        const object = await store.get(spec.bucket, f.objectKey, null).catch(() => null);
        if (object) {
          body = await decode(object.body).catch(() => "");
          if (bodies.size >= BODY_CACHE_MAX) bodies.delete(bodies.keys().next().value!);
          bodies.set(memo, body);
        }
      }
    }
    out.push({
      key: f.objectKey ?? `nodes/${f.id}`,
      text: `${f.name}\n${body}`,
      at: f.updatedAt.getTime(),
      metadata: { kind: "file" },
    });
  }
  return out;
}

async function recordDocs(spec: Extract<IndexSpec, { kind: "records" }>): Promise<LocalDoc[]> {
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

async function tableDocs(spec: Extract<IndexSpec, { kind: "table" }>): Promise<LocalDoc[]> {
  const store = databaseStore();
  if (!store) return [];
  const [rows] = await store.batch(spec.d1, [
    { sql: `SELECT * FROM (${spec.query}) ORDER BY meta_updated DESC, id LIMIT ${maxDocs}` },
  ]);
  capped("table", rows?.length ?? 0);
  return (rows ?? []).map((r) => ({
    key: `${r.id}.md`,
    text: `${r.title ?? ""}\n${r.content ?? ""}`,
    at: r.meta_updated === undefined || r.meta_updated === null ? null : Number(r.meta_updated),
    metadata: { kind: "row" },
  }));
}

export const collectLocal = (spec: IndexSpec): Promise<LocalDoc[]> =>
  spec.kind === "drive"
    ? driveDocs(spec)
    : spec.kind === "records"
      ? recordDocs(spec)
      : tableDocs(spec);
