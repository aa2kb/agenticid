import { newId } from "../ids";
import type { Who } from "./access";
import { activeTable } from "./active-table";
import { activityInsert } from "./activity-insert";
import { checkCapacity } from "./check-capacity";
import { checkPeople } from "./check-people";
import { checkRelations } from "./check-relations";
import { checkRequired } from "./check-required";
import { ident } from "./ident";
import { loadCatalog } from "./load-catalog";
import { openForWriting } from "./open-for-writing";
import { presentRow } from "./present-row";
import type { ApiRow } from "./present-row";
import { readValues } from "./read-values";
import type { FieldValue } from "./read-values";
import { recordEvent } from "./record-event";
import type { Statement } from "./store";
import type { TableTarget } from "./targets";
import { valueChanges } from "./value-changes";
import { writeRow } from "./write-row";

type NewRow = { tableKey: string; values: readonly FieldValue[]; id: string; at: number };

/** The writes of a new row: the row, its place in `record_refs` and the first entry of its timeline. */
function rowInserts(who: Who, { at, id, tableKey, values }: NewRow): Statement[] {
  const refId = newId("rr");
  const system = ["id", "created_at", "updated_at", "created_by", "updated_by"];
  const columns = [...system, ...values.map(({ field }) => field.key)].map((name) => ident(name));
  const marks = columns.map(() => "?").join(", ");
  const stored = values.map((value) => value.stored);
  return [
    {
      sql: `INSERT INTO ${ident(tableKey)} (${columns.join(", ")}) VALUES (${marks})`,
      params: [id, at, at, who.agentId, who.agentId, ...stored],
    },
    {
      sql: `INSERT INTO "record_refs" ("id", "table_key", "row_id", "created_at") VALUES (?, ?, ?, ?)`,
      params: [refId, tableKey, id, at],
    },
    activityInsert(who, { refId, action: "row.created", changes: valueChanges(values), at }),
  ];
}

/** Adds a row to a table. Takes the Editor role. */
export async function addRow(
  who: Who,
  { databaseId, table: tableKey }: TableTarget,
  input: { data: Record<string, unknown> },
): Promise<ApiRow> {
  const source = await openForWriting(who, databaseId, "Adding rows");
  await checkCapacity(source.opened.instance);
  const table = activeTable(await loadCatalog(source), tableKey);
  const values = readValues(table, input.data);
  checkRequired(table, values);
  await checkPeople(source.opened.database, values);
  await checkRelations(source, values);
  const id = newId("rec");
  const target = { databaseId, table: tableKey, row: id };
  const writes = rowInserts(who, { tableKey, values, id, at: Date.now() });
  const { row } = await writeRow(source, target, writes);
  await recordEvent(who, { databaseId, action: "row.created", tableKey, recordId: id });
  return presentRow(table, row);
}
