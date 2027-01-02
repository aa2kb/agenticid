import { z } from "zod";

import type { FieldDef } from "@/lib/databases/field-def";

import { ident } from "./ident";
import { inCondition } from "./in-condition";
import type { Catalog, TableDef } from "./load-catalog";
import type { ApiRow } from "./present-row";
import type { Ready } from "./ready";
import type { RowLabels } from "./row-page";
import { runStatements } from "./run-statements";
import type { Row, Statement } from "./store";

const labelRow = z.object({ id: z.string(), label: z.string().nullable().optional() });

/** The label of a row when another table points at it: its first text field, else its id. */
const findLabelField = (table: TableDef): FieldDef | undefined =>
  table.fields.find(
    ({ archived, type }) => !archived && (type === "short_text" || type === "email"),
  );

function labelSelect(target: TableDef, ids: readonly string[]): Statement {
  const label = findLabelField(target);
  const columns = label ? `"id", ${ident(label.key)} AS "label"` : `"id"`;
  const { params, sql } = inCondition("id", ids);
  return { sql: `SELECT ${columns} FROM ${ident(target.key)} WHERE ${sql}`, params };
}

/** The ids a relation field points at on this page, each once. */
function findTargets({ key }: FieldDef, rows: readonly ApiRow[]): string[] {
  const values = rows.map((row) => row.data[key]);
  return [...new Set(values.filter((value) => typeof value === "string"))];
}

const readLabels = (rows: readonly Row[]): Record<string, string> =>
  Object.fromEntries(
    labelRow
      .array()
      .parse(rows)
      .map(({ id, label }) => [id, label === "" ? id : (label ?? id)]),
  );

type Page = { table: TableDef; rows: readonly ApiRow[] };

/** For each relation field, the label of every row it points at on this page. */
export async function relationLabels(
  source: Ready,
  catalog: Catalog,
  { rows, table }: Page,
): Promise<RowLabels> {
  const lookups = table.fields.flatMap((field) => {
    if (field.archived || field.type !== "relation") return [];
    const target = catalog.tables.find(({ key }) => key === field.settings.table);
    const ids = findTargets(field, rows);
    return target && ids.length > 0 ? [{ key: field.key, select: labelSelect(target, ids) }] : [];
  });
  if (lookups.length === 0) return {};
  const results = await runStatements(
    source,
    lookups.map(({ select }) => select),
  );
  return Object.fromEntries(
    lookups.map(({ key }, index) => [key, readLabels(results[index] ?? [])]),
  );
}
