import { databaseGrants, databases } from "@schema";
import { and, asc, eq, inArray } from "void/db";

import { db } from "@/server/database";

import type { Who } from "./access";
import { describeDatabases } from "./describe-databases";
import type { DatabaseInfo } from "./describe-databases";
import { grantApplies } from "./grant-applies";

/** Every database the agent has a role on (own, through a team, or through All Agents), by name. */
export async function listDatabases(
  who: Who,
  { archived = false }: { archived?: boolean } = {},
): Promise<DatabaseInfo[]> {
  const granted = db
    .select({ id: databaseGrants.databaseId })
    .from(databaseGrants)
    .where(and(eq(databaseGrants.workspaceId, who.workspaceId), grantApplies(who)));
  const visible = and(
    eq(databases.workspaceId, who.workspaceId),
    eq(databases.status, archived ? "archived" : "active"),
    inArray(databases.id, granted),
  );
  const rows = await db
    .select()
    .from(databases)
    .where(visible)
    .orderBy(asc(databases.name), asc(databases.id));
  return describeDatabases(who, rows);
}
