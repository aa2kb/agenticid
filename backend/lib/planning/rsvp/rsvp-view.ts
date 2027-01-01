import { publicBrand } from "../../workspace/branding";
import type { EventRow, GuestRow } from "../calendar/event-row";
import { shownTimes } from "../calendar/shown-times";
import { whenText } from "../mail/when-text";
import { guestByToken } from "./guest-by-token";

/** What the answer link shows: one event for one guest, without the other guests. */
export type RsvpView = Pick<EventRow, "title" | "allDay" | "repeat" | "location" | "notes"> & {
  branding: Awaited<ReturnType<typeof publicBrand>>;
  organizer: string;
  when: string;
  start: string;
  end: string;
  guest: string;
  response: GuestRow["response"];
};

/**
 * The event for the guest holding `token`. The token belongs to one guest of one event and opens that event and nothing
 * else (no calendar, no other guests, no workspace data); it ends when the event is deleted or the guest is removed.
 */
export async function rsvpView(token: string): Promise<RsvpView> {
  const { guest, event, organizer } = await guestByToken(token);
  return {
    branding: await publicBrand(event.workspaceId),
    title: event.title,
    organizer,
    when: whenText(event),
    allDay: event.allDay,
    ...shownTimes(event),
    repeat: event.repeat,
    location: event.location,
    notes: event.notes,
    guest: guest.email,
    response: guest.response,
  };
}
