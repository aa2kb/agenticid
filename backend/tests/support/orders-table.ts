import type { Who } from "@/server/databases/access";
import { createDatabase } from "@/server/databases/create-database";
import { createTable } from "@/server/databases/create-table";
import type { TableTarget } from "@/server/databases/targets";

/** Creates the database "Orders" with one table of orders, owned by `who`. */
export async function createOrders(who: Who): Promise<TableTarget> {
  const { id } = await createDatabase(who, { name: "Orders" });
  await createTable(who, id, {
    key: "orders",
    label: "Orders",
    fields: [
      { name: "customer", type: "short_text", required: true },
      { name: "units", type: "integer" },
      { name: "contact_email", type: "email" },
    ],
  });
  return { databaseId: id, table: "orders" };
}
