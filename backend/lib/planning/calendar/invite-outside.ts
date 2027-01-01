import type { Caller } from "../../teams/caller";
import { mailGuests } from "../mail/mail-guests";
import { recordDelivery } from "../mail/record-delivery";
import type { GuestRow } from "./event-row";
import { guestsOf } from "./guests-of";
import { storedEvent } from "./stored-event";

type Mailing = { kind: "invite" | "update"; only?: (guest: GuestRow) => boolean };

/** Mails the guests outside the workspace (never fails the change) and records who was reached. */
export async function inviteOutside(
  caller: Caller,
  eventId: string,
  { kind, only = () => true }: Mailing,
): Promise<void> {
  const event = await storedEvent(caller.workspaceId, eventId);
  if (!event) return;
  const everyone = await guestsOf(caller.workspaceId, [eventId]);
  const guests = everyone.filter((guest) => !guest.agentId && only(guest));
  if (guests.length === 0) return;
  await recordDelivery(await mailGuests(caller, event, { guests, kind }));
}
