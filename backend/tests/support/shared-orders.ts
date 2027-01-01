import { addRow } from "@/server/databases/add-row";
import type { ApiRow } from "@/server/databases/present-row";
import { putGrant } from "@/server/databases/put-grant";
import type { TableTarget } from "@/server/databases/targets";

import { seedDatabaseTeam } from "./database-team";
import type { DatabaseTeam } from "./database-team";
import { createOrders } from "./orders-table";

type SharedOrders = { team: DatabaseTeam; other: DatabaseTeam; orders: TableTarget; row: ApiRow };

/** Two workspaces: one has orders with a secret row, shared with all of it; the other has nothing. */
export async function seedSharedOrders(): Promise<SharedOrders> {
  const team = await seedDatabaseTeam();
  const other = await seedDatabaseTeam();
  const orders = await createOrders(team.ann);
  const row = await addRow(team.ann, orders, { data: { customer__text: "secret" } });
  await putGrant(team.ann, orders.databaseId, {
    subjectType: "workspace",
    subjectId: team.workspaceId,
    role: "owner",
  });
  return { team, other, orders, row };
}
