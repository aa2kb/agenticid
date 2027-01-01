import type { Who } from "./access";
import { loadCatalog } from "./load-catalog";
import { openAsOwner } from "./open-as-owner";
import type { OpenCatalog } from "./open-catalog";
import { ready } from "./ready";

/** Opens a database to change its schema, which only an Owner may. `change` ends the refusal, such as "add tables". */
export async function openSchema(
  who: Who,
  databaseId: string,
  change: string,
): Promise<OpenCatalog> {
  const source = await ready(await openAsOwner(who, databaseId, change));
  return { source, catalog: await loadCatalog(source) };
}
