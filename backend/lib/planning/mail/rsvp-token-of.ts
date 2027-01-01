import { calendarGuests } from "@schema";
import { eq } from "void/db";

import { db } from "@/server/database";

import type { GuestRow } from "../calendar/event-row";
import { newRsvpToken } from "./new-rsvp-token";

/** The secret of a guest's answer link; a guest without one gets it now. */
export async function rsvpTokenOf({ id, rsvpToken }: GuestRow): Promise<string> {
  if (rsvpToken) return rsvpToken;
  const fresh = newRsvpToken();
  await db.update(calendarGuests).set({ rsvpToken: fresh }).where(eq(calendarGuests.id, id));
  return fresh;
}
