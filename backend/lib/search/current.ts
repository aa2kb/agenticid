import { sql } from "void/db";

/** Read current application records for search verification and outbox delivery.
 * Table hits are checked by the authorized row resolver against the live customer schema. */
import { db } from "@/server/database";

import type { IndexSpec } from "./types";

const SAFE = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const BATCH = 50;
const chunks = <T>(list: T[], size = BATCH): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, (i + 1) * size),
  );

/** "title\ncontent" by key (`<kind>__<id>` for records); a key with no entry is no longer searchable. */
export type LiveText = { text: string; updated: number };

export async function currentText(
  spec: Extract<IndexSpec, { kind: "records" }>,
  keys: string[],
): Promise<Map<string, LiveText>> {
  const out = new Map<string, LiveText>();
  const wanted = keys.filter((k) => SAFE.test(k));
  const all = sql`SELECT id, title, content, updated_at FROM (SELECT * FROM search_records UNION ALL SELECT * FROM search_database_records) AS records WHERE workspace_id = ${spec.workspaceId}`;
  for (const part of chunks(wanted)) {
    const rows = (
      await db.execute(
        sql`${all} AND id IN (${sql.join(
          part.map((k) => sql`${k}`),
          sql`, `,
        )})`,
      )
    ).rows;
    for (const r of rows) {
      const [id, title, content, updated] = Array.isArray(r)
        ? r
        : (["id", "title", "content", "updated_at"] as const).map((k) => r[k]);
      out.set(String(id), { updated: Number(updated), text: `${title ?? ""}\n${content ?? ""}` });
    }
  }
  return out;
}
