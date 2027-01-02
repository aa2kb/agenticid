import { FIELD_TYPES, SUFFIX } from "./field-types";
import type { FieldType } from "./field-types";

const FULL = /^([a-z][a-z0-9]*(?:_[a-z0-9]+)*)__([a-z]+)$/;
const SUFFIX_TO_TYPE: ReadonlyMap<string, FieldType> = new Map(
  FIELD_TYPES.map((type) => [SUFFIX[type], type]),
);

/** `contact_email__email` into its parts, or null when it is not a full field key. */
export function parseFullName(key: string): { name: string; type: FieldType } | null {
  const [, name = "", suffix = ""] = FULL.exec(key) ?? [];
  const type = SUFFIX_TO_TYPE.get(suffix);
  return type ? { name, type } : null;
}
