import type { Who } from "./access";
import { activeTable } from "./active-table";
import { findField } from "./find-field";
import { openCatalog } from "./open-catalog";
import { presentField } from "./present-field";
import type { ApiField } from "./present-field";
import type { FieldTarget } from "./targets";

/** One field of a table, archived or not. */
export async function getField(who: Who, target: FieldTarget): Promise<ApiField> {
  const { catalog } = await openCatalog(who, target.databaseId);
  return presentField(findField(activeTable(catalog, target.table), target.field));
}
