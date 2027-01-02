import { databaseInstances, databases } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import type { DatabaseRow, InstanceRow, Opened, Who } from "./access";
import { rolesFor } from "./roles-for";

async function findDatabase(who: Who, databaseId: string): Promise<DatabaseRow | undefined> {
  const [database] = await db
    .select()
    .from(databases)
    .where(and(eq(databases.workspaceId, who.workspaceId), eq(databases.id, databaseId)))
    .limit(1);
  return database;
}

async function findInstance(who: Who, databaseId: string): Promise<InstanceRow | undefined> {
  const [instance] = await db
    .select()
    .from(databaseInstances)
    .where(
      and(
        eq(databaseInstances.workspaceId, who.workspaceId),
        eq(databaseInstances.databaseId, databaseId),
      ),
    )
    .limit(1);
  return instance;
}

/** One database this caller may see, with its role and D1 mapping; the safe 404 otherwise (also when it is archived and `allowArchived` is off). */
export async function openDatabase(
  who: Who,
  databaseId: string,
  { allowArchived }: { allowArchived?: boolean } = {},
): Promise<Opened> {
  const database = await findDatabase(who, databaseId);
  if (!database) throw notFound();
  const roles = await rolesFor(who, [database]);
  const role = roles.get(database.id);
  if (!role) throw notFound();
  if (database.status === "archived" && !allowArchived) throw notFound();
  const instance = await findInstance(who, database.id);
  if (!instance) throw notFound();
  return { database, instance, role };
}
