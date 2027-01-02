import { checkBareName } from "@/lib/databases/check-bare-name";
import type { FieldDef } from "@/lib/databases/field-def";
import { labelFromName } from "@/lib/databases/label-from-name";
import { LIMITS } from "@/lib/databases/limits";

import { ApiProblemError } from "../api/problem";
import type { Who } from "./access";
import { buildField } from "./build-field";
import type { FieldInput } from "./build-field";
import { checkColumnLimit } from "./check-column-limit";
import { createTableSql } from "./create-table-sql";
import { fieldInsert } from "./field-insert";
import { indexSql } from "./index-sql";
import { invalidInput } from "./invalid-input";
import type { Catalog, TableDef } from "./load-catalog";
import { nextPosition } from "./next-position";
import { openSchema } from "./open-schema";
import { presentTable } from "./present-table";
import type { ApiTable } from "./present-table";
import { recordEvent } from "./record-event";
import { runStatements } from "./run-statements";
import { specOf } from "./spec-of";
import type { Statement } from "./store";
import { versionGuard } from "./version-guard";

export type TableInput = {
  key: string;
  label?: string | undefined;
  fields?: FieldInput[] | undefined;
};

/** The names of the history tables every database has. */
const RESERVED_KEYS: ReadonlySet<string> = new Set(["record_refs", "record_timeline"]);

function cleanKey(input: TableInput, { tables }: Catalog): string {
  const checked = checkBareName(input.key, "table key");
  if (!checked.ok) throw invalidInput(`key: ${checked.message}`, "invalid_table");
  const key = checked.name;
  if (RESERVED_KEYS.has(key) || key.startsWith("sqlite")) {
    throw invalidInput(`key: "${key}" is reserved`, "invalid_table");
  }
  const twin = tables.find((table) => table.key === key);
  if (!twin) return key;
  const note = twin.archived ? " (archived)" : "";
  throw new ApiProblemError(409, "name_taken", `The database already has a table "${key}"${note}`);
}

function checkTableLimit({ tables }: Catalog): void {
  if (tables.filter((table) => !table.archived).length < LIMITS.maxTables) return;
  throw new ApiProblemError(409, "table_limit", `A database can have ${LIMITS.maxTables} tables`);
}

function buildTable(input: TableInput, catalog: Catalog): TableDef {
  const key = cleanKey(input, catalog);
  checkTableLimit(catalog);
  const label = (input.label ?? "").trim() || labelFromName(key);
  if (label.length > LIMITS.labelMax) {
    throw invalidInput(`label can have up to ${LIMITS.labelMax} characters`, "invalid_table");
  }
  const fields: FieldDef[] = [];
  for (const field of input.fields ?? []) fields.push(buildField(field, catalog, { key, fields }));
  checkColumnLimit(fields.length);
  return { key, label, position: nextPosition(catalog.tables), archived: false, fields };
}

const tableInsert = ({ key, label, position }: TableDef, at: number): Statement => ({
  sql: `INSERT INTO "_ag_tables" ("key", "label", "position", "archived_at", "created_at", "updated_at") VALUES (?, ?, ?, NULL, ?, ?)`,
  params: [key, label, position, at, at],
});

/** Creates a table with its fields. Only an Owner may. */
export async function createTable(
  who: Who,
  databaseId: string,
  input: TableInput,
): Promise<ApiTable> {
  const { source, catalog } = await openSchema(who, databaseId, "add tables");
  const table = buildTable(input, catalog);
  const { fields, key, label } = table;
  const at = Date.now();
  await runStatements(source, [
    versionGuard(catalog.version),
    {
      sql: createTableSql(
        key,
        fields.map((field) => specOf(field)),
      ),
    },
    { sql: indexSql(key) },
    tableInsert(table, at),
    ...fields.map((field) => fieldInsert(key, field, at)),
  ]);
  await recordEvent(who, { databaseId, action: "table.created", tableKey: key, detail: label });
  const saved = fields.map((field) => ({ ...field, updatedAt: at }));
  return presentTable({ ...table, updatedAt: at, fields: saved });
}
