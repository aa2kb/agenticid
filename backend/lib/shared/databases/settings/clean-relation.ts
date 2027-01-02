import { checkBareName } from "../check-bare-name";
import { fieldProblem } from "../field-problem";
import type { RawSettings, SettingsCheck } from "./settings-check";

/** Relation fields: the key of the table that they point to. */
export function cleanRelation(input: RawSettings): SettingsCheck {
  const table = checkBareName(input.table, "table");
  if (!table.ok) return fieldProblem(`table: ${table.message}`);
  return { ok: true, settings: { table: table.name } };
}
