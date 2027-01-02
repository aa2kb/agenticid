import { agents, calendarEvents, calendarGuests } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../../api/not-found";
import type { EventRow, GuestRow } from "../calendar/event-row";

export type Invitation = { guest: GuestRow; event: EventRow; organizer: string };

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;

/** The guest behind an answer link, with its event; 404 for anything that is not the token of a guest. */
export async function guestByToken(token: string): Promise<Invitation> {
  if (!TOKEN.test(token)) throw notFound();
  const [invitation] = await db
    .select({ guest: calendarGuests, event: calendarEvents, organizer: agents.displayName })
    .from(calendarGuests)
    .innerJoin(
      calendarEvents,
      and(
        eq(calendarEvents.workspaceId, calendarGuests.workspaceId),
        eq(calendarEvents.id, calendarGuests.eventId),
      ),
    )
    .innerJoin(
      agents,
      and(
        eq(agents.workspaceId, calendarEvents.workspaceId),
        eq(agents.id, calendarEvents.ownerAgentId),
      ),
    )
    .where(eq(calendarGuests.rsvpToken, token))
    .limit(1);
  if (!invitation) throw notFound();
  return invitation;
}
