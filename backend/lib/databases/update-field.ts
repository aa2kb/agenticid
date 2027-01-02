import type { FieldDef } from "@/lib/databases/field-def";

import { ApiProblemError } from "../api/problem";
import type { Who } from "./access";
import { activeTable } from "./active-table";
import { checkSeen } from "./check-seen";
import type { FieldChange, FieldUpdate, Impact } from "./field-change";
import { fieldStatements } from "./field-statements";
import { findField } from "./find-field";
import { openSchema } from "./open-schema";
import { planField } from "./plan-field";
import { presentField } from "./present-field";
import { recordEvent } from "./record-event";
import { runStatements } from "./run-statements";
import { scanField } from "./scan-field";
import type { Statement } from "./store";
import type { FieldTarget } from "./targets";
import { versionGuard } from "./version-guard";

const NAMED_SAMPLES = 3;

/** Values that do not fit stop the change, unless the caller asked to empty them and the field may be empty. */
function checkValuesFit(
  next: FieldDef,
  impact: Impact,
  { clearInvalid = false }: FieldChange,
): void {
  if (impact.invalid === 0 || (clearInvalid && !next.required)) return;
  const advice = clearInvalid
    ? " (a required field cannot be cleared)"
    : ". Preview the change, fix those values, or set clearInvalid to empty them";
  const first = impact.samples.slice(0, NAMED_SAMPLES).map(({ id, message }) => `${id} ${message}`);
  throw new ApiProblemError(
    409,
    "incompatible_values",
    `${impact.invalid} of ${impact.rows} row${impact.rows === 1 ? "" : "s"} would not fit ${next.key}${advice}. First: ${first.join("; ")}`,
  );
}

const definitionUpdate = (next: FieldDef, at: number): Statement => ({
  sql: `UPDATE "_ag_fields" SET "name" = ?, "type" = ?, "label" = ?, "required" = ?, "default_json" = ?, "settings_json" = ?, "updated_at" = ? WHERE "id" = ?`,
  params: [
    next.name,
    next.type,
    next.label,
    next.required ? 1 : 0,
    next.default === null ? null : JSON.stringify(next.default),
    JSON.stringify(next.settings),
    at,
    next.id,
  ],
});

/** Changes a field's definition and converts its values, or only previews what would happen. Only an Owner may. */
export async function updateField(
  who: Who,
  { databaseId, table: tableKey, field: key }: FieldTarget,
  input: FieldChange,
): Promise<FieldUpdate> {
  const { source, catalog } = await openSchema(who, databaseId, "change fields");
  const table = activeTable(catalog, tableKey);
  const old = findField(table, key);
  if (old.archived) throw new ApiProblemError(409, "field_archived", `${old.key} is archived`);
  if (!input.preview) checkSeen("field", old.updatedAt, input.updatedAt);
  const next = planField(table, old, input);
  const measured = await scanField(source, tableKey, { old, next });
  const { impact } = measured;
  if (input.preview) return { field: presentField(next), impact, applied: false };
  checkValuesFit(next, impact, input);
  const updatedAt = Math.max(Date.now(), (old.updatedAt ?? 0) + 1);
  await runStatements(source, [
    versionGuard(catalog.version),
    ...fieldStatements({ table, old, next, measured }),
    definitionUpdate(next, updatedAt),
  ]);
  await recordEvent(who, { databaseId, action: "field.updated", tableKey, detail: next.key });
  return { field: presentField({ ...next, updatedAt }), impact, applied: true };
}
