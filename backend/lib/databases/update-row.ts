import { ApiProblemError } from "../api/problem";
import type { Who } from "./access";
import { activeTable } from "./active-table";
import { activityInsert } from "./activity-insert";
import { checkCapacity } from "./check-capacity";
import { checkPeople } from "./check-people";
import { checkRelations } from "./check-relations";
import { checkVersion } from "./check-version";
import { findRow } from "./find-row";
import { findRowRef } from "./find-row-ref";
import { ident } from "./ident";
import { invalidInput } from "./invalid-input";
import { loadCatalog } from "./load-catalog";
import { openForWriting } from "./open-for-writing";
import { presentRow } from "./present-row";
import type { ApiRow } from "./present-row";
import { readValues } from "./read-values";
import type { FieldValue } from "./read-values";
import type { Ready } from "./ready";
import { recordEvent } from "./record-event";
import type { Row, Statement } from "./store";
import type { RowTarget } from "./targets";
import { valueChanges } from "./value-changes";
import { writeRow } from "./write-row";

type RowChange = { data: Record<string, unknown>; version?: number | undefined };
type Edit = { before: Row; changed: readonly FieldValue[]; version: number; refId: string };

/** Writes the row only at the version the caller saw, and its timeline entry only when that write won. */
function rowUpdates(
  who: Who,
  { row: rowId, table: tableKey }: RowTarget,
  { before, changed, refId, version }: Edit,
): Statement[] {
  const at = Date.now();
  const table = ident(tableKey);
  const sets = changed.map(({ field }) => `${ident(field.key)} = ?`).join(", ");
  const stored = changed.map((value) => value.stored);
  const won = {
    sql: `EXISTS (SELECT 1 FROM ${table} WHERE "id" = ? AND "version" = ? AND "updated_at" = ? AND "updated_by" = ?)`,
    params: [rowId, version + 1, at, who.agentId],
  };
  const changes = valueChanges(changed, before);
  return [
    {
      sql: `UPDATE ${table} SET ${sets}, "updated_at" = ?, "updated_by" = ?, "version" = "version" + 1 WHERE "id" = ? AND "version" = ? AND "archived_at" IS NULL RETURNING "id"`,
      params: [...stored, at, who.agentId, rowId, version],
    },
    activityInsert(who, { refId, action: "row.updated", changes, at, when: won }),
  ];
}

/** Saves the values that differ. A change by someone else at the same moment wins, and this one gets a 409. */
async function saveValues(
  who: Who,
  target: RowTarget,
  { source, ...edit }: Omit<Edit, "refId"> & { source: Ready },
): Promise<Row> {
  const refId = await findRowRef(source, target.table, target.row);
  const { results, row } = await writeRow(
    source,
    target,
    rowUpdates(who, target, { ...edit, refId }),
  );
  if (results[0]?.length !== 0) return row;
  throw new ApiProblemError(
    409,
    "version_conflict",
    "Someone changed this row at the same moment. Reload it and apply your change again",
  );
}

/** Changes the values of a row, keeping the ones not sent. Takes the Editor role. */
export async function updateRow(who: Who, target: RowTarget, input: RowChange): Promise<ApiRow> {
  const { databaseId, row: rowId, table: tableKey } = target;
  const source = await openForWriting(who, databaseId, "Changing rows");
  await checkCapacity(source.opened.instance);
  const table = activeTable(await loadCatalog(source), tableKey);
  const values = readValues(table, input.data);
  if (values.length === 0) throw invalidInput("data: send at least one field to change");
  const before = await findRow(source, tableKey, rowId);
  const current = presentRow(table, before);
  if (current.archivedAt !== null) {
    throw new ApiProblemError(409, "row_archived", "This row is archived");
  }
  const version = checkVersion(current, input.version);
  // Only the values that differ are written and logged.
  const changed = values.filter(({ field, stored }) => before[field.key] !== stored);
  if (changed.length === 0) return current;
  await checkPeople(source.opened.database, changed);
  await checkRelations(source, changed);
  const row = await saveValues(who, target, { source, before, changed, version });
  await recordEvent(who, { databaseId, action: "row.updated", tableKey, recordId: rowId });
  return presentRow(table, row);
}
