import type { Who } from "./access";
import { loadCatalog } from "./load-catalog";
import type { Catalog } from "./load-catalog";
import { openDatabase } from "./open-database";
import { ready } from "./ready";
import type { Ready } from "./ready";

/** An open database with the catalog it had at this moment. */
export type OpenCatalog = { source: Ready; catalog: Catalog };

/** Opens a database the caller may see and reads its catalog. */
export async function openCatalog(who: Who, databaseId: string): Promise<OpenCatalog> {
  const opened = await openDatabase(who, databaseId);
  const source = await ready(opened);
  return { source, catalog: await loadCatalog(source) };
}
