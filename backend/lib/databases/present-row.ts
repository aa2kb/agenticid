import { z } from "zod";

import type { Shown } from "@/lib/databases/field-def";
import { showValue } from "@/lib/databases/show-value";

import type { TableDef } from "./load-catalog";
import type { Row } from "./store";

export type ApiRow = {
  id: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
  updatedBy: string;
  archivedAt: number | null;
  data: Record<string, Shown>;
};

const systemRow = z.object({
  id: z.string(),
  version: z.number(),
  created_at: z.number(),
  updated_at: z.number(),
  created_by: z.string(),
  updated_by: z.string(),
  archived_at: z.number().nullable(),
});

/** A stored row as the API shows it: its active fields, or only the keys asked for. */
export function presentRow(table: TableDef, row: Row, only?: ReadonlySet<string>): ApiRow {
  const stored = systemRow.parse(row);
  const shown = table.fields.filter(
    ({ archived, key }) => !archived && key in row && (only === undefined || only.has(key)),
  );
  return {
    id: stored.id,
    version: stored.version,
    createdAt: stored.created_at,
    updatedAt: stored.updated_at,
    createdBy: stored.created_by,
    updatedBy: stored.updated_by,
    archivedAt: stored.archived_at,
    data: Object.fromEntries(shown.map((field) => [field.key, showValue(field, row[field.key])])),
  };
}
