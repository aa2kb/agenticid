/** database_events: the record of who did what, for the agent profile's All activity. Written after the change committed. */
import { databaseEvents } from "@schema";
import type { SQLWrapper } from "drizzle-orm";

import { db } from "@/server/database";

import { newId } from "../ids";
import type { Who } from "./access";

export type EventInput = {
  databaseId: string;
  action: string;
  tableKey?: string;
  recordId?: string;
  detail?: string;
};

const MAX_DETAIL = 200;

/** The insert of one event, to await on its own or to run in the transaction of the change it records. */
export function eventInsert(
  who: Who,
  event: EventInput,
  at = new Date(),
): PromiseLike<unknown> & SQLWrapper {
  return db.insert(databaseEvents).values({
    id: newId("de"),
    workspaceId: who.workspaceId,
    databaseId: event.databaseId,
    action: event.action,
    actorType: "agent",
    actorId: who.agentId,
    tableKey: event.tableKey ?? "",
    recordId: event.recordId ?? "",
    detail: (event.detail ?? "").slice(0, MAX_DETAIL),
    createdAt: at,
  });
}
