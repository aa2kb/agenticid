import { databases } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import type { DatabaseRow, Who } from "./access";
import { eventInsert } from "./event-insert";

type DatabaseChange = {
  action: "database.updated" | "database.archived";
  set: Partial<DatabaseRow>;
};

/** Changes a database's own row, with its audit entry and its event. The D1 database and its data stay as they are. */
export async function saveDatabase(
  who: Who,
  database: DatabaseRow,
  { action, set }: DatabaseChange,
): Promise<void> {
  const { workspaceId, agentId } = who;
  const at = new Date();
  const detail = set.name ?? database.name;
  const isDatabase = and(eq(databases.workspaceId, workspaceId), eq(databases.id, database.id));
  const author = { workspaceId, actorType: "agent", actorId: agentId } as const;
  await atomic([
    db
      .update(databases)
      .set({ ...set, updatedAt: at })
      .where(isDatabase),
    auditEntry(author, action, "database", database.id, at),
    eventInsert(who, { databaseId: database.id, action, detail }, at),
  ]);
}
