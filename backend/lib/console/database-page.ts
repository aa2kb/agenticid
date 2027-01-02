import type { User } from "@schema";

import { drivePage } from "./drive-page";
import type { ActingAgentPage } from "./drive-page";

type DatabaseQuery = {
  agent?: string | undefined;
  database?: string | undefined;
  table?: string | undefined;
  row?: string | undefined;
};
type DatabasePage = ActingAgentPage & {
  database: string | null;
  table: string | null;
  row: string | null;
};

/** Databases: which agent the person acts as (the one named in ?agent=, else the first), and what to open (?database=&table=&row=); the data loads from /api/databases. */
export async function databasePage(
  user: User,
  orgId: string | null,
  query: DatabaseQuery,
): Promise<DatabasePage> {
  const base = await drivePage(user, orgId, query);
  return {
    ...base,
    database: query.database ?? null,
    table: query.table ?? null,
    row: query.row ?? null,
  };
}
