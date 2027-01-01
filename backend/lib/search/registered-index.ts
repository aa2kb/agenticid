import { findIndex } from "./find-index";
import type { IndexRow, IndexSource } from "./index-row";

/** The registry row that was just written for a source, by this request or by one that came first. */
export async function registeredIndex(source: IndexSource): Promise<IndexRow> {
  const row = await findIndex(source);
  if (!row) throw new Error("Search index was not registered");
  return row;
}
