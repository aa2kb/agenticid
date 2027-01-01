import { drawTable } from "./draw-table";

type List = { rows: readonly (readonly string[])[]; header: readonly string[]; empty: string };

/** Draws a list as a table, or says that it is empty. */
export function drawList({ rows, header, empty }: List): string {
  return rows.length > 0 ? drawTable(rows, header) : `${empty}\n`;
}
