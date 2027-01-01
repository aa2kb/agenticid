import type { DatabaseTable } from "@/lib/api/operations";

import { drawTable } from "../output/draw-table";
import { FIELD_HEADER, drawField } from "./draw-field";

/** Describes a table for a person, with its fields. */
export function describeTable({ label, key, archived, updatedAt, fields }: DatabaseTable): string {
  const rows = fields.map((field) => drawField(field));
  const heading = `${label} (${key})${archived ? " archived" : ""}`;
  return `${heading}\nUpdated-at ${updatedAt}\n${drawTable(rows, FIELD_HEADER)}`;
}
