import type { Who } from "./access";
import { activeTable } from "./active-table";
import { activityInsert } from "./activity-insert";
import { findRow } from "./find-row";
import { findRowRef } from "./find-row-ref";
import { ident } from "./ident";
import { loadCatalog } from "./load-catalog";
import { openForWriting } from "./open-for-writing";
import { presentRow } from "./present-row";
import type { ApiRow } from "./present-row";
import { recordEvent } from "./record-event";
import type { RowTarget } from "./targets";
import { writeRow } from "./write-row";

/** Archiving keeps the row, its references and its history; it only leaves the default list. */
export async function archiveRow(who: Who, target: RowTarget): Promise<ApiRow> {
  const { databaseId, row: rowId, table: tableKey } = target;
  const source = await openForWriting(who, databaseId, "Archiving rows");
  const table = activeTable(await loadCatalog(source), tableKey);
  const before = await findRow(source, tableKey, rowId);
  if (before.archived_at !== null) return presentRow(table, before);
  const refId = await findRowRef(source, tableKey, rowId);
  const at = Date.now();
  const { row } = await writeRow(source, target, [
    {
      sql: `UPDATE ${ident(tableKey)} SET "archived_at" = ?, "updated_at" = ?, "updated_by" = ?, "version" = "version" + 1 WHERE "id" = ? AND "archived_at" IS NULL`,
      params: [at, at, who.agentId, rowId],
    },
    activityInsert(who, { refId, action: "row.archived", changes: [], at }),
  ]);
  await recordEvent(who, { databaseId, action: "row.archived", tableKey, recordId: rowId });
  return presentRow(table, row);
}
