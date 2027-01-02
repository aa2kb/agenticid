import { notFound } from "../api/not-found";
import type { Catalog, TableDef } from "./load-catalog";

/** A table of the catalog that is not archived; the 404 otherwise. */
export function activeTable(catalog: Catalog, key: string): TableDef {
  const found = catalog.tables.find((table) => table.key === key && !table.archived);
  if (!found) throw notFound();
  return found;
}
