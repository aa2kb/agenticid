import type { Who } from "./access";
import { openCatalog } from "./open-catalog";
import { presentTable } from "./present-table";
import type { ApiTable } from "./present-table";

/** The tables of a database that are not archived, in their order. */
export async function listTables(who: Who, databaseId: string): Promise<ApiTable[]> {
  const { catalog } = await openCatalog(who, databaseId);
  return catalog.tables.filter((table) => !table.archived).map((table) => presentTable(table));
}
