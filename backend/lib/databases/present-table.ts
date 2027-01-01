import type { TableDef } from "./load-catalog";
import { presentField } from "./present-field";
import type { ApiField } from "./present-field";

export type ApiTable = {
  key: string;
  label: string;
  position: number;
  archived: boolean;
  updatedAt: number;
  fields: ApiField[];
};

/** A table as the API shows it, with all its fields. */
export const presentTable = (table: TableDef): ApiTable => ({
  key: table.key,
  label: table.label,
  position: table.position,
  archived: table.archived,
  updatedAt: table.updatedAt ?? 0,
  fields: table.fields.map((field) => presentField(field)),
});
