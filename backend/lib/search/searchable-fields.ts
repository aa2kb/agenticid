import { SEARCHABLE_FIELD_TYPES } from "./types";

const TYPES: ReadonlySet<string> = new Set(SEARCHABLE_FIELD_TYPES);

/** The columns of a table that are matched AND may be shown: its active text fields. One rule for both (types.ts). */
export const searchableFields = <Field extends { type: string; archived: boolean }>(table: {
  fields: Field[];
}): Field[] => table.fields.filter((field) => !field.archived && TYPES.has(field.type));
