import type { FieldType } from "./field-types";

export type SelectOption = { key: string; label: string };
export type Settings = {
  maxLength?: number;
  min?: number;
  max?: number;
  precision?: number;
  scale?: number;
  options?: SelectOption[];
  /** relation: the key of the table in the same database. */
  table?: string;
};

/** What a value is stored as in D1. */
export type Stored = string | number | null;
/** What the API and CLI show. */
export type Shown = string | number | boolean | null;

export type Rules = { type: FieldType; settings: Settings; required: boolean };

/** A field definition: a catalog row as the API shows it. */
export type FieldDef = {
  id: string;
  /** The bare name: `contact_email`. */
  name: string;
  type: FieldType;
  /** The full, public and physical key: `contact_email__email`. */
  key: string;
  label: string;
  required: boolean;
  default: Shown;
  settings: Settings;
  position: number;
  archived: boolean;
  /** When the definition last changed (ms). Carried by schema edits so a stale one is refused. */
  updatedAt?: number;
};
