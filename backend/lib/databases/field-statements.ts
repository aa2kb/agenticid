import type { FieldDef } from "@/lib/databases/field-def";
import { SQL_TYPE } from "@/lib/databases/field-types";

import { fieldDifference } from "./field-difference";
import { ident } from "./ident";
import type { TableDef } from "./load-catalog";
import type { Measured } from "./measure-impact";
import { rebuildStatements } from "./rebuild-statements";
import { specOf } from "./spec-of";
import type { Statement } from "./store";

type FieldPlan = { table: TableDef; old: FieldDef; next: FieldDef; measured: Measured };

/** Stages the converted values in a column with the new name; the table is then rebuilt around it. */
function stageConverted({ measured, next, old, table }: FieldPlan): Statement[] {
  const name = ident(table.key);
  const column = ident(next.key);
  const added = { sql: `ALTER TABLE ${name} ADD COLUMN ${column} ${SQL_TYPE[next.type]}` };
  if (measured.bulkCopy) {
    return [added, { sql: `UPDATE ${name} SET ${column} = ${ident(old.key)}` }];
  }
  const sql = `UPDATE ${name} SET ${column} = ? WHERE "id" = ?`;
  return [added, ...measured.updates.map(({ id, stored }) => ({ sql, params: [stored, id] }))];
}

/** Empties the values that do not fit the new definition. */
function clearRefused({ measured, old, table }: FieldPlan): Statement[] {
  const sql = `UPDATE ${ident(table.key)} SET ${ident(old.key)} = NULL WHERE "id" = ?`;
  return measured.updates
    .filter(({ stored }) => stored === null)
    .map(({ id }) => ({ sql, params: [id] }));
}

/** Rows without a value get the default when the field becomes required. */
function fillDefault({ next, old, table }: FieldPlan): Statement[] {
  const converted = next.type !== old.type;
  if (!next.required || next.default === null || (old.required && !converted)) return [];
  const column = ident(converted ? next.key : old.key);
  const sql = `UPDATE ${ident(table.key)} SET ${column} = ? WHERE ${column} IS NULL`;
  return [{ sql, params: [specOf(next).storedDefault] }];
}

/** Changes the field's column in the real table: nothing, a rename, or a rebuild of the table with its rows. */
export function fieldStatements(plan: FieldPlan): Statement[] {
  const { next, old, table } = plan;
  const changed = fieldDifference(old, next);
  if (!changed.constraints && !changed.key) return [];
  if (!changed.constraints && !changed.default) {
    const names = `${ident(old.key)} TO ${ident(next.key)}`;
    return [{ sql: `ALTER TABLE ${ident(table.key)} RENAME COLUMN ${names}` }];
  }
  const specs = table.fields.map((field) => specOf(field.id === old.id ? next : field));
  const copy = new Map(changed.key && !changed.type ? [[next.key, ident(old.key)]] : []);
  return [
    ...(changed.type ? stageConverted(plan) : clearRefused(plan)),
    ...fillDefault(plan),
    ...rebuildStatements(table.key, specs, copy),
  ];
}
