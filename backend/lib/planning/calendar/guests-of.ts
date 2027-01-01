import { calendarGuests } from "@schema";
import { and, asc, eq, inArray } from "void/db";

import { db } from "@/server/database";

import type { GuestRow } from "./event-row";

/** The guests of the events, in the order they were invited. */
export async function guestsOf(workspaceId: string, eventIds: string[]): Promise<GuestRow[]> {
  if (eventIds.length === 0) return [];
  return db
    .select()
    .from(calendarGuests)
    .where(
      and(eq(calendarGuests.workspaceId, workspaceId), inArray(calendarGuests.eventId, eventIds)),
    )
    .orderBy(asc(calendarGuests.invitedAt), asc(calendarGuests.email));
}
