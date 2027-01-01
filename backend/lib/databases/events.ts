/** database_events: the record of who did what, for the agent profile's All activity. Written after the change committed. */
import { databaseEvents } from "@schema";

import { db } from "@/server/database";

import { newId } from "../ids";
import { searchLayoutChanged } from "../search/layout";
import type { Who } from "./access";

export type EventInput = {
  databaseId: string;
  action: string;
  tableKey?: string;
  recordId?: string;
  detail?: string;
};

export const eventInsert = (who: Who, e: EventInput, at = new Date()) =>
  db.insert(databaseEvents).values({
    id: newId("de"),
    workspaceId: who.workspaceId,
    databaseId: e.databaseId,
    action: e.action,
    actorType: "agent",
    actorId: who.agentId,
    tableKey: e.tableKey ?? "",
    recordId: e.recordId ?? "",
    detail: (e.detail ?? "").slice(0, 200),
    createdAt: at,
  });

/** Records the event of a change that already committed in the database's own D1. A failure is logged, never fatal. */
export async function recordEvent(who: Who, e: EventInput): Promise<void> {
  try {
    await eventInsert(who, e);
    await searchLayoutChanged(who.workspaceId, e);
  } catch (error) {
    console.error(`Could not record database event ${e.action}`, error);
  }
}
