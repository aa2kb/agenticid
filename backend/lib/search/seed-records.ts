import { searchOutbox } from "@schema";
import { sql } from "void/db";

import { db } from "@/server/database";

import type { IndexRow } from "./index-row";

/** How many records one step of the index reads. */
export const RECORDS_PAGE = 50;

/** The last key of the page, and whether it was the last page. */
type SeededPage = { last: string; end: boolean };

/** Queues the next page of record keys that the index still has to fill or sweep. */
export async function seedRecords(row: IndexRow, now: number): Promise<SeededPage> {
  // Keyset paging never copies record contents into the queue. Concurrent edits increment seq.
  const after = row.filledAt ? row.sweepAfter : row.fillAfter;
  const page =
    await db.execute(sql`SELECT id FROM (SELECT * FROM search_records UNION ALL SELECT * FROM search_database_records) AS docs
    WHERE workspace_id = ${row.workspaceId} AND id > ${after} ORDER BY id LIMIT ${RECORDS_PAGE}`);
  const keys = page.rows.map((record) => String(record.id));
  if (keys.length > 0) {
    await db
      .insert(searchOutbox)
      .values(
        keys.map((itemKey) => ({
          workspaceId: row.workspaceId,
          itemKey,
          source: "records",
          createdAt: now,
        })),
      )
      .onConflictDoNothing();
  }
  return { last: keys.at(-1) ?? after, end: keys.length < RECORDS_PAGE };
}
