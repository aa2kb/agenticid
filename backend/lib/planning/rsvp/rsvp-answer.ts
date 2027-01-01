import { calendarGuests } from "@schema";
import { eq } from "void/db";

import { db } from "@/server/database";

import { RESPONSES } from "../calendar/rules";
import { invalidField } from "../invalid-field";
import { guestByToken } from "./guest-by-token";
import { rsvpView } from "./rsvp-view";
import type { RsvpView } from "./rsvp-view";

/** The guest holding the token answers (again). Anyone holding the link can answer for the guest. */
export async function rsvpAnswer(token: string, sent: unknown): Promise<RsvpView> {
  const response = RESPONSES.find((known) => known === sent);
  if (!response) throw invalidField("response", `use ${RESPONSES.join(", ")}`);
  const { guest } = await guestByToken(token);
  await db
    .update(calendarGuests)
    .set({ response, respondedAt: new Date() })
    .where(eq(calendarGuests.id, guest.id));
  return rsvpView(token);
}
