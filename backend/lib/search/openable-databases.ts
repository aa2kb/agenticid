import { databaseInstances, databases } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Opened } from "../databases/access";
import { rolesFor } from "../databases/roles-for";
import type { ItemContext } from "../items/context";
import { askingAgents } from "./asking-agents";

async function activeDatabases(
  workspaceId: string,
  only: string | undefined,
): Promise<Omit<Opened, "role">[]> {
  return db
    .select({ database: databases, instance: databaseInstances })
    .from(databases)
    .innerJoin(
      databaseInstances,
      and(
        eq(databaseInstances.workspaceId, databases.workspaceId),
        eq(databaseInstances.databaseId, databases.id),
      ),
    )
    .where(
      and(
        eq(databases.workspaceId, workspaceId),
        eq(databases.status, "active"),
        only ? eq(databases.id, only) : undefined,
      ),
    );
}

/** The databases the asker may open now (with their opened form, for the table indexes). */
export async function openableDatabases(
  ctx: ItemContext,
  only?: string,
): Promise<Map<string, Opened>> {
  const openable = new Map<string, Opened>();
  let pending = await activeDatabases(ctx.workspaceId, only);
  if (pending.length === 0) return openable;
  // Evaluate each agent against all remaining databases in one query, in the same order as viaAgents.
  for (const who of await askingAgents(ctx)) {
    const roles = await rolesFor(
      who,
      pending.map((row) => row.database),
    );
    for (const row of pending) {
      const role = roles.get(row.database.id);
      if (role) openable.set(row.database.id, { ...row, role });
    }
    pending = pending.filter((row) => !openable.has(row.database.id));
    if (pending.length === 0) break;
  }
  return openable;
}
