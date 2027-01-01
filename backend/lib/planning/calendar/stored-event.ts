import { calendarEvents } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { EventRow } from "./event-row";

/** An event of the workspace as it is stored, whoever may see it. */
export async function storedEvent(
  workspaceId: string,
  eventId: string,
): Promise<EventRow | undefined> {
  const [event] = await db
    .select()
    .from(calendarEvents)
    .where(and(eq(calendarEvents.workspaceId, workspaceId), eq(calendarEvents.id, eventId)))
    .limit(1);
  return event;
}
