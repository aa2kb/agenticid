import type { Shown } from "@/lib/databases/field-def";
import type { FieldType } from "@/lib/databases/field-types";

import type { ApiField } from "./present-field";

export type FieldChange = {
  name?: string | undefined;
  type?: FieldType | undefined;
  label?: string | undefined;
  required?: boolean | undefined;
  default?: Shown | undefined;
  settings?: Record<string, unknown> | undefined;
  clearInvalid?: boolean | undefined;
  preview?: boolean | undefined;
  updatedAt?: number | undefined;
};
/** What a change does to the rows that exist. `samples` shows the first few values that would not fit. */
export type Impact = {
  rows: number;
  invalid: number;
  rewrites: number;
  samples: { id: string; value: Shown; message: string }[];
};
export type FieldUpdate = { field: ApiField; impact: Impact; applied: boolean };
