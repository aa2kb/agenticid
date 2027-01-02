import { checkBareName } from "@/lib/databases/check-bare-name";
import { cleanSettings } from "@/lib/databases/clean-settings";
import type { FieldDef, Settings, Shown } from "@/lib/databases/field-def";
import type { FieldType } from "@/lib/databases/field-types";
import { fullName } from "@/lib/databases/full-name";
import { labelFromName } from "@/lib/databases/label-from-name";

import { ApiProblemError } from "../api/problem";
import { cleanDefault } from "./clean-default";
import type { FieldChange } from "./field-change";
import { invalidInput } from "./invalid-input";
import type { TableDef } from "./load-catalog";
import { presentField } from "./present-field";

const UNCONVERTIBLE: ReadonlySet<FieldType> = new Set<FieldType>(["person", "relation"]);

function cleanName(table: TableDef, old: FieldDef, wanted: string | undefined): string {
  if (wanted === undefined) return old.name;
  const checked = checkBareName(wanted, "name");
  if (!checked.ok) throw invalidInput(`name: ${checked.message}`, "invalid_field");
  const { name } = checked;
  if (name === old.name || table.fields.every((field) => field.name !== name)) return name;
  throw new ApiProblemError(409, "name_taken", `The table already has a field named "${name}"`);
}

function checkConvertible(old: FieldDef, type: FieldType): void {
  if (type === old.type) return;
  if (!UNCONVERTIBLE.has(type) && !UNCONVERTIBLE.has(old.type)) return;
  throw new ApiProblemError(
    409,
    "type_change_unsupported",
    `Fields of type ${old.type} cannot be converted. Add a new field and move the values`,
  );
}

/** Settings carry over when the type stays; a new type starts from the settings given. */
function planSettings(
  old: FieldDef,
  { key, type }: Pick<FieldDef, "key" | "type">,
  given: FieldChange["settings"],
): Settings {
  const kept = type === old.type ? presentField(old).settings : {};
  const cleaned = cleanSettings(type, given ?? kept);
  if (!cleaned.ok) throw invalidInput(`${key}: ${cleaned.message}`, "invalid_field");
  if (type === "relation" && cleaned.settings.table !== old.settings.table) {
    throw new ApiProblemError(
      409,
      "relation_target_locked",
      "A relation cannot point to another table. Add a new field",
    );
  }
  return cleaned.settings;
}

/** A default carries over when the type stays; a new type starts without one. */
function pickDefault(old: FieldDef, type: FieldType, given: Shown | undefined): Shown {
  if (given !== undefined) return given;
  return type === old.type ? old.default : null;
}

/** The definition a field has after this change, validated. Nothing is written. */
export function planField(table: TableDef, old: FieldDef, change: FieldChange): FieldDef {
  const type = change.type ?? old.type;
  const name = cleanName(table, old, change.name);
  checkConvertible(old, type);
  const key = fullName(name, type);
  const settings = planSettings(old, { key, type }, change.settings);
  const label = change.label === undefined ? old.label : change.label.trim() || labelFromName(name);
  const wanted = pickDefault(old, type, change.default);
  return {
    ...old,
    name,
    type,
    key,
    label,
    required: change.required ?? old.required,
    default: cleanDefault({ key, type, settings }, wanted),
    settings,
  };
}
