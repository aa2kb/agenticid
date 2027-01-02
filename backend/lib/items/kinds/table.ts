import { itemRef } from "@/lib/items/item-ref";

import { can } from "../../databases/access";
import { databaseInfo } from "../../databases/database-info";
import { getTable } from "../../databases/get-table";
import { agentSlug } from "../agent-slug";
import { AREA_CRUMBS } from "../area-crumbs";
import type { ItemContext } from "../context";
import type { KindItem } from "../item";
import { itemCrumb } from "../item-crumb";
import { queryText } from "../query-text";
import { viaAgents } from "../via-agents";

/** A table of a database, opened as the first agent of the asker that may read the database. */
export async function tableItem(
  ctx: ItemContext,
  databaseId: string,
  tableKey: string,
): Promise<KindItem> {
  const { value, agentId } = await viaAgents(ctx, async (who) => ({
    database: await databaseInfo(who, databaseId),
    table: await getTable(who, databaseId, tableKey),
  }));
  const { database, table } = value;
  const agent = await agentSlug(ctx.workspaceId, agentId);
  const fields = table.fields.filter((field) => !field.archived);
  const parent = itemCrumb(database.name, itemRef("database", database.id));
  return {
    title: table.label,
    subtitle: `Table in ${database.name}`,
    area: "databases",
    nativePath: `/databases${queryText({ agent, database: database.id, table: table.key })}`,
    parent,
    breadcrumbs: [AREA_CRUMBS.databases, parent],
    details: [
      { label: "Fields", value: String(fields.length) },
      { label: "Field names", value: fields.map((field) => field.label).join(", ") || "None" },
      { label: "Your role", value: database.role },
    ],
    chips: [{ label: "database", value: database.name }],
    comment: can.comment(database.role),
  };
}
