import { LIMITS } from "@/lib/databases/fields";

import type { Who } from "./access";
import { activeTable } from "./active-table";
import { checkSeen } from "./check-seen";
import { invalidInput } from "./invalid-input";
import { openSchema } from "./open-schema";
import { presentTable } from "./present-table";
import type { ApiTable } from "./present-table";
import { recordEvent } from "./record-event";
import { runStatements } from "./run-statements";
import type { TableTarget } from "./targets";
import { versionGuard } from "./version-guard";

type TableChange = { label: string; updatedAt?: number | undefined };

/** Changes a table's label. The key is the table's physical name and never changes. Only an Owner may. */
export async function updateTable(
  who: Who,
  { databaseId, table: key }: TableTarget,
  input: TableChange,
): Promise<ApiTable> {
  const { source, catalog } = await openSchema(who, databaseId, "change tables");
  const table = activeTable(catalog, key);
  checkSeen("table", table.updatedAt, input.updatedAt);
  const label = input.label.trim();
  if (!label || label.length > LIMITS.labelMax) {
    throw invalidInput(`label must have 1 to ${LIMITS.labelMax} characters`, "invalid_table");
  }
  const updatedAt = Math.max(Date.now(), (table.updatedAt ?? 0) + 1);
  await runStatements(source, [
    versionGuard(catalog.version),
    {
      sql: `UPDATE "_ag_tables" SET "label" = ?, "updated_at" = ? WHERE "key" = ?`,
      params: [label, updatedAt, key],
    },
  ]);
  await recordEvent(who, { databaseId, action: "table.updated", tableKey: key, detail: label });
  return presentTable({ ...table, label, updatedAt });
}
