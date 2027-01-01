import { ident } from "./ident";
import { invalidInput } from "./invalid-input";
import type { FieldValue } from "./read-values";
import type { Ready } from "./ready";
import { runStatements } from "./run-statements";

/** Checks that every row a relation field names exists and is not archived. */
export async function checkRelations(source: Ready, values: readonly FieldValue[]): Promise<void> {
  const relations = values.flatMap(({ field, stored }) => {
    const { table } = field.settings;
    return table === undefined || stored === null ? [] : [{ key: field.key, table, id: stored }];
  });
  if (relations.length === 0) return;
  const found = await runStatements(
    source,
    relations.map(({ id, table }) => ({
      sql: `SELECT 1 AS ok FROM ${ident(table)} WHERE "id" = ? AND "archived_at" IS NULL`,
      params: [id],
    })),
  );
  const missing = relations.find((_, index) => found[index]?.length === 0);
  if (!missing) return;
  throw invalidInput(`${missing.key}: no row ${missing.id} in ${missing.table}`, "invalid_value");
}
