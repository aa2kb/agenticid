/**
 * Invitations by email for guests outside the workspace. The mail comes from the organizer's own mailbox through the
 * normal sending path, so it shows in the organizer's Sent mail and counts in its sending limit. One message per guest,
 * so nobody sees another guest's address, each with the guest's own answer link (`/rsvp/<token>`) and an .ics file that
 * adds the event to any calendar app.
 *
 * Sending never fails the calendar change: the event is saved first, then each guest is marked `emailed` or `failed`.
 * A change is mailed once: a guest already `emailed` hears again only when the event itself changed, and a `failed` guest
 * is tried again on the next edit of the event. An invitation is never sent twice for the same state.
 */
import { APP_URL } from "@/lib/brand";

import { logFailure } from "../../log-failure";
import { sendMail } from "../../mail/send-mail";
import { senderOf } from "../../mail/sender-of";
import type { Caller } from "../../teams/caller";
import { publicBrand } from "../../workspace/branding";
import { invitationHtml } from "../../workspace/invitation";
import type { EventRow, GuestRow } from "../calendar/event-row";
import { icsFor } from "./ics-for";
import type { InviteKind } from "./invite-kind";
import { messageFor } from "./message-for";
import { organizerOf } from "./organizer-of";
import type { Organizer } from "./organizer-of";
import { rsvpTokenOf } from "./rsvp-token-of";

export type Delivery = "emailed" | "failed";
type Mailing = {
  event: EventRow;
  kind: InviteKind;
  organizer: Organizer;
  brand: Awaited<ReturnType<typeof publicBrand>>;
};

const base64 = (text: string): string =>
  btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCodePoint(byte)).join(""));

async function mailGuest(guest: GuestRow, mailing: Mailing): Promise<Delivery> {
  const { event, kind, organizer, brand } = mailing;
  const { actor, name } = organizer;
  const link = `${APP_URL}/rsvp/${await rsvpTokenOf(guest)}`;
  const message = messageFor(event, { kind, link, organizer: name ?? "The organizer" });
  const { address } = await senderOf(actor);
  const invitation = { kind, link, guestEmail: guest.email };
  const ics = icsFor(event, { ...invitation, organizer: { name: name ?? "", address } });
  const method = kind === "cancel" ? "CANCEL" : "PUBLISH";
  const sent = await sendMail(actor, {
    to: [guest.email],
    cc: [],
    bcc: [],
    ...message,
    html: invitationHtml(brand, message.text, link),
    attachments: [
      {
        filename: "invite.ics",
        contentType: `text/calendar; charset=utf-8; method=${method}`,
        content: base64(ics),
      },
    ],
  });
  return sent.rejected.length > 0 ? "failed" : "emailed";
}

/**
 * Mails `kind` to each guest from the organizer's mailbox, one after the other. Returns what happened per guest id; a
 * message that cannot be sent never fails the call. Agents of the workspace are not mailed: they have the event in their
 * own calendar.
 */
export async function mailGuests(
  caller: Caller,
  event: EventRow,
  { guests, kind }: { guests: GuestRow[]; kind: InviteKind },
): Promise<ReadonlyMap<string, Delivery>> {
  const outside = guests.filter((guest) => !guest.agentId);
  const outcome = new Map<string, Delivery>();
  if (outside.length === 0) return outcome;
  const organizer = await organizerOf(caller, event.ownerAgentId);
  const brand = await publicBrand(caller.workspaceId);
  const failed = logFailure(`Calendar invitation of ${event.id} not sent`, "error");
  for (const guest of outside) {
    const delivery = await mailGuest(guest, { event, kind, organizer, brand }).catch(failed);
    outcome.set(guest.id, delivery ?? "failed");
  }
  return outcome;
}
