import { sql } from "void/db";

/** Read current application records for search verification and outbox delivery.
 * Table hits are checked by the authorized row resolver against the live customer schema. */
import { db } from "@/server/database";

import { inChunks } from "./in-chunks";
import { rowValues } from "./row-values";
import { textOrEmpty } from "./text-or-empty";
import type { IndexSpec } from "./types";

const SAFE = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const BATCH = 50;
const COLUMNS = ["id", "title", "content", "updated_at"] as const;

/** "title\ncontent" by key (`<kind>__<id>` for records); a key with no entry is no longer searchable. */
export type LiveText = { text: string; updated: number };

/** What the named records of the workspace say now. */
export async function currentText(
  spec: Extract<IndexSpec, { kind: "records" }>,
  keys: string[],
): Promise<Map<string, LiveText>> {
  const texts = new Map<string, LiveText>();
  const wanted = keys.filter((key) => SAFE.test(key));
  const all = sql`SELECT id, title, content, updated_at FROM (SELECT * FROM search_records UNION ALL SELECT * FROM search_database_records) AS records WHERE workspace_id = ${spec.workspaceId}`;
  for (const part of inChunks(wanted, BATCH)) {
    const named = sql.join(
      part.map((key) => sql`${key}`),
      sql`, `,
    );
    const { rows } = await db.execute(sql`${all} AND id IN (${named})`);
    for (const row of rows) {
      const [id, title, content, updated] = rowValues(row, COLUMNS);
      texts.set(String(id), {
        updated: Number(updated),
        text: `${textOrEmpty(title)}\n${textOrEmpty(content)}`,
      });
    }
  }
  return texts;
}
