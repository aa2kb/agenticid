import type { FieldDef } from "@/lib/databases/field-def";

import { ApiProblemError } from "../api/problem";
import type { Who } from "./access";
import { activeTable } from "./active-table";
import { buildField } from "./build-field";
import type { FieldInput } from "./build-field";
import { checkColumnLimit } from "./check-column-limit";
import { columnSql } from "./column-sql";
import { countRows } from "./count-rows";
import { fieldInsert } from "./field-insert";
import { ident } from "./ident";
import { openSchema } from "./open-schema";
import { presentField } from "./present-field";
import type { ApiField } from "./present-field";
import { recordEvent } from "./record-event";
import { runStatements } from "./run-statements";
import { specOf } from "./spec-of";
import type { TableTarget } from "./targets";
import { versionGuard } from "./version-guard";

/** A required field without a default fits only a table that has no rows yet. */
function checkRowsFit(field: FieldDef, rows: number): void {
  if (!field.required || field.default !== null || rows === 0) return;
  throw new ApiProblemError(
    409,
    "field_needs_default",
    `${rows} existing row${rows === 1 ? "" : "s"} would have no value for the required field ${field.key}. Give it a default, or add it as optional`,
  );
}

/** Adds a field to a table. Only an Owner may. */
export async function addField(
  who: Who,
  { databaseId, table: tableKey }: TableTarget,
  input: FieldInput,
): Promise<ApiField> {
  const { source, catalog } = await openSchema(who, databaseId, "add fields");
  const table = activeTable(catalog, tableKey);
  const field = buildField(input, catalog, table);
  checkColumnLimit(table.fields.length + 1);
  checkRowsFit(field, await countRows(source, tableKey));
  const at = Date.now();
  await runStatements(source, [
    versionGuard(catalog.version),
    { sql: `ALTER TABLE ${ident(tableKey)} ADD COLUMN ${columnSql(specOf(field))}` },
    fieldInsert(tableKey, field, at),
  ]);
  await recordEvent(who, { databaseId, action: "field.added", tableKey, detail: field.key });
  return presentField({ ...field, updatedAt: at });
}
