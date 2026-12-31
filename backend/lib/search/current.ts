/**
 * The CURRENT text of a search match, read with the app's own access (the application Postgres connection, and the per-database D1 REST token
 * it already has). An index that reads a connected source trails it by up to one sync, so what a match shows is read again here,
 * at query time: an item that is gone, archived or no longer says what matched is dropped before anything is returned.
 *
 * Drive files need no such read: an object is written once under its own key and never replaced, so a chunk cannot be out of date
 * (whether the file may still be opened is checked like every other match, engine.ts).
 */
import { db } from "@/server/database";
import { sql } from "void/db";
import { databaseStore } from "../databases/store";
import type { IndexSpec } from "./types";

const SAFE = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const BATCH = 50;
const chunks = <T>(list: T[], size = BATCH): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** "title\ncontent" by key (`<kind>__<id>` for records, the row id for a table); a key with no entry is no longer searchable. */
export type LiveText = { text: string; updated: number };

export async function currentText(spec: Exclude<IndexSpec, { kind: "drive" }>, keys: string[]): Promise<Map<string, LiveText>> {
  const out = new Map<string, LiveText>();
  const wanted = keys.filter((k) => SAFE.test(k));
  if (spec.kind === "records") {
    const all = sql`SELECT id, title, content, updated_at FROM (SELECT * FROM search_records UNION ALL SELECT * FROM search_database_records) AS records WHERE workspace_id = ${spec.workspaceId}`;
    for (const part of chunks(wanted)) {
      // The driver answers rows as objects (D1) or as value lists in column order (the test database): read both.
      const rows = (await db.execute(sql`${all} AND id IN (${sql.join(part.map((k) => sql`${k}`), sql`, `)})`)).rows;
      for (const r of rows) {
        const [id, title, content, updated] = Array.isArray(r) ? r : (["id", "title", "content", "updated_at"] as const).map((k) => (r as Record<string, unknown>)[k]);
        out.set(String(id), { updated: Number(updated), text: `${title ?? ""}\n${content ?? ""}` });
      }
    }
    return out;
  }
  const store = databaseStore();
  if (!store) throw new Error("Databases are not available");
  for (const part of chunks(wanted)) {
    const [rows] = await store.batch(spec.d1, [{ sql: `SELECT * FROM (${spec.query}) WHERE id IN (${part.map(() => "?").join(", ")})`, params: part }]);
    for (const r of rows ?? []) out.set(String(r.id), { updated: Number(r.meta_updated), text: `${r.title ?? ""}\n${r.content ?? ""}` });
  }
  return out;
}
