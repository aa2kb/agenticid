import type { Who } from "./access";
import { activeTable } from "./active-table";
import { openCatalog } from "./open-catalog";
import { presentTable } from "./present-table";
import type { ApiTable } from "./present-table";

/** One table with its fields; the 404 when it is missing or archived. */
export async function getTable(who: Who, databaseId: string, key: string): Promise<ApiTable> {
  const { catalog } = await openCatalog(who, databaseId);
  return presentTable(activeTable(catalog, key));
}
