import type { Who } from "./access";
import { activeTable } from "./active-table";
import { openCatalog } from "./open-catalog";
import { presentField } from "./present-field";
import type { ApiField } from "./present-field";
import type { TableTarget } from "./targets";

/** The fields of a table, without the archived ones unless asked for. */
export async function listFields(
  who: Who,
  target: TableTarget,
  { archived }: { archived?: boolean } = {},
): Promise<ApiField[]> {
  const { catalog } = await openCatalog(who, target.databaseId);
  const { fields } = activeTable(catalog, target.table);
  const listed = archived ? fields : fields.filter((field) => !field.archived);
  return listed.map((field) => presentField(field));
}
