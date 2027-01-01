import { calendarEvents } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

/** The titles of the events that still exist, for the activity reader, which has already decided who may see them. */
export async function eventTitles(
  workspaceId: string,
  ids: string[],
): Promise<ReadonlyMap<string, string>> {
  if (ids.length === 0) return new Map();
  const found = await db
    .select({ id: calendarEvents.id, title: calendarEvents.title })
    .from(calendarEvents)
    .where(and(eq(calendarEvents.workspaceId, workspaceId), inArray(calendarEvents.id, ids)));
  return new Map(found.map(({ id, title }) => [id, title]));
}
