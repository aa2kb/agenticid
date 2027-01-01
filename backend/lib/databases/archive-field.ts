import type { Who } from "./access";
import { activeTable } from "./active-table";
import { findField } from "./find-field";
import { openSchema } from "./open-schema";
import { presentField } from "./present-field";
import type { ApiField } from "./present-field";
import { rebuildStatements } from "./rebuild-statements";
import { recordEvent } from "./record-event";
import { runStatements } from "./run-statements";
import { specOf } from "./spec-of";
import type { FieldTarget } from "./targets";
import { versionGuard } from "./version-guard";

/** Archives a field; its column and values stay. Only an Owner may. */
export async function archiveField(
  who: Who,
  { databaseId, table: tableKey, field: key }: FieldTarget,
): Promise<ApiField> {
  const { source, catalog } = await openSchema(who, databaseId, "archive fields");
  const table = activeTable(catalog, tableKey);
  const field = findField(table, key);
  if (field.archived) return presentField(field);
  const next = { ...field, archived: true };
  const specs = table.fields.map((known) => specOf(known.id === field.id ? next : known));
  const at = Date.now();
  await runStatements(source, [
    versionGuard(catalog.version),
    // A required column stops being NOT NULL so rows can still be added without it.
    ...(field.required ? rebuildStatements(tableKey, specs, new Map()) : []),
    {
      sql: `UPDATE "_ag_fields" SET "archived_at" = ?, "updated_at" = ? WHERE "id" = ?`,
      params: [at, at, field.id],
    },
  ]);
  await recordEvent(who, { databaseId, action: "field.archived", tableKey, detail: key });
  return presentField(next);
}
