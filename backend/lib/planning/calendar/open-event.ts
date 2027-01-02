import { calendarGuests } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../../api/not-found";
import type { EventRow } from "./event-row";
import { storedEvent } from "./stored-event";

type Opening = { agentId: string; eventId: string };

async function isGuest({ agentId, eventId }: Opening): Promise<boolean> {
  const invited = await db
    .select({ id: calendarGuests.id })
    .from(calendarGuests)
    .where(and(eq(calendarGuests.eventId, eventId), eq(calendarGuests.agentId, agentId)))
    .limit(1);
  return invited.length > 0;
}

/** The event if the agent organizes it or is a guest of it; otherwise it does not exist for them. */
export async function openEvent(workspaceId: string, opening: Opening): Promise<EventRow> {
  const event = await storedEvent(workspaceId, opening.eventId);
  if (!event) throw notFound();
  if (event.ownerAgentId !== opening.agentId && !(await isGuest(opening))) throw notFound();
  return event;
}
