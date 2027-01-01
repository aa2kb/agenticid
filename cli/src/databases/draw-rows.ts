import type { DatabaseRow } from "@/lib/api/operations";

import { clipText } from "../output/clip-text";
import { drawTable } from "../output/draw-table";

const LENGTH = 30;

/** Draws rows in a table, with a column for each field that has a value in one of them. */
export function drawRows(rows: readonly DatabaseRow[]): string {
  if (rows.length === 0) return "No rows\n";
  const keys = [...new Set(rows.flatMap(({ data }) => Object.keys(data)))];
  const cells = rows.map(({ id, version, data }) => [
    id,
    String(version),
    ...keys.map((key) => clipText(String(data[key] ?? ""), LENGTH)),
  ]);
  return drawTable(cells, ["ID", "VER", ...keys]);
}
