import { checkBareName } from "@/lib/databases/check-bare-name";
import { cleanSettings } from "@/lib/databases/clean-settings";
import type { FieldDef, Settings, Shown } from "@/lib/databases/field-def";
import { FIELD_TYPES } from "@/lib/databases/field-types";
import type { FieldType } from "@/lib/databases/field-types";
import { fullName } from "@/lib/databases/full-name";
import { labelFromName } from "@/lib/databases/label-from-name";
import { LIMITS } from "@/lib/databases/limits";

import { ApiProblemError } from "../api/problem";
import { newId } from "../ids";
import { cleanDefault } from "./clean-default";
import { invalidInput } from "./invalid-input";
import type { Catalog, TableDef } from "./load-catalog";
import { nextPosition } from "./next-position";

export type FieldInput = {
  name: string;
  type: FieldType;
  label?: string | undefined;
  required?: boolean | undefined;
  default?: Shown | undefined;
  settings?: Record<string, unknown> | undefined;
};
/** The table a field joins: one of the catalog, or one that is being created. */
type NewHome = Pick<TableDef, "key" | "fields">;

function cleanName(input: FieldInput, siblings: readonly FieldDef[]): string {
  const checked = checkBareName(input.name, "name");
  if (!checked.ok) throw invalidInput(`name: ${checked.message}`, "invalid_field");
  const { name } = checked;
  const twin = siblings.find((field) => field.name === name);
  if (!twin) return name;
  throw new ApiProblemError(
    409,
    "name_taken",
    `The table already has a field named "${name}" (${twin.key})`,
  );
}

function cleanLabel(input: FieldInput, name: string): string {
  const label = (input.label ?? "").trim() || labelFromName(name);
  if (label.length <= LIMITS.labelMax) return label;
  throw invalidInput(`label can have up to ${LIMITS.labelMax} characters`, "invalid_field");
}

/** A relation points to a table of this database that is not archived, or to its own table. */
function checkRelation(key: string, target: string | undefined, known: ReadonlySet<string>): void {
  if (target !== undefined && known.has(target)) return;
  throw invalidInput(
    `${key}: the table "${target}" does not exist in this database`,
    "invalid_field",
  );
}

function checkSettings(key: string, input: FieldInput): Settings {
  const cleaned = cleanSettings(input.type, input.settings);
  if (!cleaned.ok) throw invalidInput(`${key}: ${cleaned.message}`, "invalid_field");
  return cleaned.settings;
}

/** Validates a field definition (bare name plus type, as the API and CLI receive it) and places it last in its table. */
export function buildField(input: FieldInput, catalog: Catalog, home: NewHome): FieldDef {
  const { type } = input;
  if (!FIELD_TYPES.includes(type)) {
    throw invalidInput(`type: pick one of ${FIELD_TYPES.join(", ")}`, "invalid_field");
  }
  const name = cleanName(input, home.fields);
  const key = fullName(name, type);
  const settings = checkSettings(key, input);
  if (type === "relation") {
    const active = catalog.tables.filter((table) => !table.archived).map((table) => table.key);
    checkRelation(key, settings.table, new Set([home.key, ...active]));
  }
  return {
    id: newId("fld"),
    name,
    type,
    key,
    label: cleanLabel(input, name),
    required: input.required ?? false,
    default: cleanDefault({ key, type, settings }, input.default),
    settings,
    position: nextPosition(home.fields),
    archived: false,
  };
}
