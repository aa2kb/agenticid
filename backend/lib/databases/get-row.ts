import type { Who } from "./access";
import { activeTable } from "./active-table";
import { findRow } from "./find-row";
import { openCatalog } from "./open-catalog";
import { presentRow } from "./present-row";
import type { ApiRow } from "./present-row";
import type { RowTarget } from "./targets";

/** One row of a table, archived or not. */
export async function getRow(who: Who, { databaseId, table, row }: RowTarget): Promise<ApiRow> {
  const { source, catalog } = await openCatalog(who, databaseId);
  const definition = activeTable(catalog, table);
  return presentRow(definition, await findRow(source, table, row));
}
