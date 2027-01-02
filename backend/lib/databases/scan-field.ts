import { z } from "zod";

import type { FieldDef } from "@/lib/databases/field-def";

import { ApiProblemError } from "../api/problem";
import { countRows } from "./count-rows";
import { fieldDifference } from "./field-difference";
import { ident } from "./ident";
import { measureImpact } from "./measure-impact";
import type { Measured, StoredValue } from "./measure-impact";
import type { Ready } from "./ready";
import { runStatements } from "./run-statements";

const SCAN_LIMIT = 100_000;
const REWRITE_LIMIT = 2000;

const valueRow = z.object({ id: z.string(), value: z.union([z.string(), z.number(), z.null()]) });

const writeCount = (count: number): string => count.toLocaleString("en");

async function readValues(source: Ready, tableKey: string, column: string): Promise<StoredValue[]> {
  const total = await countRows(source, tableKey);
  if (total === 0) return [];
  if (total > SCAN_LIMIT) {
    throw new ApiProblemError(
      413,
      "table_too_large",
      `This change needs to check every row, and the table has more than ${writeCount(SCAN_LIMIT)}. Archive rows or split the table first`,
    );
  }
  const sql = `SELECT "id", ${ident(column)} AS "value" FROM ${ident(tableKey)}`;
  const [rows = []] = await runStatements(source, [{ sql }]);
  return rows.map((row) => valueRow.parse(row));
}

type FieldPair = { old: FieldDef; next: FieldDef };

/** What a new definition does to the values that exist. Rows are read only when one of them may no longer fit. */
export async function scanField(
  source: Ready,
  tableKey: string,
  { next, old }: FieldPair,
): Promise<Measured> {
  const { constraints } = fieldDifference(old, next);
  const values = constraints ? await readValues(source, tableKey, old.key) : [];
  const measured = measureImpact(old, next, values);
  const { rewrites } = measured.impact;
  if (rewrites <= REWRITE_LIMIT) return measured;
  throw new ApiProblemError(
    413,
    "change_too_large",
    `Converting ${old.key} to ${next.key} rewrites ${writeCount(rewrites)} values; up to ${writeCount(REWRITE_LIMIT)} can be converted at once. Add a new field instead`,
  );
}
