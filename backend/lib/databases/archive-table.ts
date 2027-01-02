import { ApiProblemError } from "../api/problem";
import type { Who } from "./access";
import { activeTable } from "./active-table";
import type { Catalog, TableDef } from "./load-catalog";
import { openSchema } from "./open-schema";
import { presentTable } from "./present-table";
import type { ApiTable } from "./present-table";
import { recordEvent } from "./record-event";
import { runStatements } from "./run-statements";
import { versionGuard } from "./version-guard";

/** The fields of this table that relate to the other one, as `table.field`. */
const relationsTo = (target: string, { fields, key }: TableDef): string[] =>
  fields
    .filter((field) => !field.archived && field.type === "relation")
    .filter((field) => field.settings.table === target)
    .map((field) => `${key}.${field.key}`);

function checkUnused({ tables }: Catalog, key: string): void {
  const others = tables.filter((table) => !table.archived && table.key !== key);
  const users = others.flatMap((table) => relationsTo(key, table));
  if (users.length === 0) return;
  throw new ApiProblemError(
    409,
    "table_in_use",
    `Other tables still relate to "${key}": ${users.join(", ")}. Archive those fields first`,
  );
}

/** Archives a table no other table relates to; its data stays. Only an Owner may. */
export async function archiveTable(who: Who, databaseId: string, key: string): Promise<ApiTable> {
  const { source, catalog } = await openSchema(who, databaseId, "archive tables");
  const table = activeTable(catalog, key);
  checkUnused(catalog, key);
  const at = Date.now();
  await runStatements(source, [
    versionGuard(catalog.version),
    {
      sql: `UPDATE "_ag_tables" SET "archived_at" = ?, "updated_at" = ? WHERE "key" = ?`,
      params: [at, at, key],
    },
  ]);
  const { label: detail } = table;
  await recordEvent(who, { databaseId, action: "table.archived", tableKey: key, detail });
  return presentTable({ ...table, archived: true });
}
