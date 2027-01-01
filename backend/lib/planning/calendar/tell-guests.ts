import type { Caller } from "../../teams/caller";
import { mailGuests } from "../mail/mail-guests";
import type { GuestRow } from "./event-row";
import { inviteOutside } from "./invite-outside";
import { storedEvent } from "./stored-event";

type Change = {
  /** The guests before the change. */
  existing: GuestRow[];
  removed: GuestRow[];
  /** What the event is, or when it happens, is different now. */
  changed: boolean;
};

const isEmailed = (guest: GuestRow): boolean => guest.delivery === "emailed";

/**
 * What the guests outside the workspace hear about an edit: a cancellation for the ones who were removed, a new or
 * failed invitation, and an update for the ones who already had the invitation when the event itself changed.
 */
export async function tellGuests(
  caller: Caller,
  eventId: string,
  { existing, removed, changed }: Change,
): Promise<void> {
  const reached = removed.filter((guest) => !guest.agentId && isEmailed(guest));
  if (reached.length > 0) {
    const event = await storedEvent(caller.workspaceId, eventId);
    if (event) await mailGuests(caller, event, { guests: reached, kind: "cancel" });
  }
  await inviteOutside(caller, eventId, { kind: "invite", only: (guest) => !isEmailed(guest) });
  if (!changed) return;
  const had = new Set(existing.filter((guest) => isEmailed(guest)).map((guest) => guest.id));
  await inviteOutside(caller, eventId, {
    kind: "update",
    only: (guest) => isEmailed(guest) && had.has(guest.id),
  });
}
