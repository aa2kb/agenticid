import { calendarEvents, calendarGuests } from "@schema";
import { and, eq } from "void/db";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";

import type { Caller } from "../../teams/caller";
import { atomic } from "../../transaction";
import { recordPlanning } from "../record";
import type { Target } from "../target";
import { changedEvent } from "./changed-event";
import type { EventFields } from "./create-event";
import type { CalendarEvent } from "./describe-events";
import type { EventRow, GuestRow } from "./event-row";
import { getEvent } from "./get-event";
import { guestInsert } from "./guest-insert";
import { guestsOf } from "./guests-of";
import { invitedGuests } from "./invited-guests";
import { ownedEvent } from "./owned-event";
import { tellGuests } from "./tell-guests";

type GuestChange = { removed: GuestRow[]; statements: SQLWrapper[] };

const isMoved = (before: EventRow, after: ReturnType<typeof changedEvent>): boolean =>
  after.startsAt.getTime() !== before.startsAt.getTime() ||
  after.endsAt.getTime() !== before.endsAt.getTime() ||
  after.allDay !== before.allDay ||
  after.repeat !== before.repeat;

/** The guests that leave and join when the whole list of addresses was sent; nobody otherwise. */
async function guestChange(
  event: EventRow,
  existing: GuestRow[],
  addresses: string[] | undefined,
): Promise<GuestChange> {
  if (addresses === undefined) return { removed: [], statements: [] };
  const { workspaceId, ownerAgentId, id } = event;
  const wanted = await invitedGuests({ workspaceId, agentId: ownerAgentId }, addresses);
  const stays = new Set(wanted.map((guest) => guest.email));
  const had = new Set(existing.map((guest) => guest.email));
  const removed = existing.filter((guest) => !stays.has(guest.email));
  const added = wanted.filter((guest) => !had.has(guest.email));
  const invitation = { workspaceId, eventId: id, at: new Date() };
  return {
    removed,
    statements: [
      ...removed.map((guest) => db.delete(calendarGuests).where(eq(calendarGuests.id, guest.id))),
      ...added.map((guest) => guestInsert(guest, invitation)),
    ],
  };
}

const askAgain = ({ workspaceId, id }: EventRow): SQLWrapper =>
  db
    .update(calendarGuests)
    .set({ response: "needs_response", respondedAt: null })
    .where(and(eq(calendarGuests.workspaceId, workspaceId), eq(calendarGuests.eventId, id)));

/** Changes what was sent. When the event happens at another time, every guest is asked to answer again. */
export async function updateEvent(
  caller: Caller,
  { id, agent }: Target,
  patch: EventFields,
): Promise<CalendarEvent> {
  const event = await ownedEvent(caller, { id, agent });
  const { workspaceId, ownerAgentId } = event;
  const fields = changedEvent(event, patch);
  const existing = await guestsOf(workspaceId, [id]);
  const { removed, statements } = await guestChange(event, existing, patch.guests);
  const moved = isMoved(event, fields);
  const at = new Date();
  const action = moved ? "rescheduled" : "updated";
  const change = { target: "calendar_event", action, at } as const;
  await atomic([
    db
      .update(calendarEvents)
      .set({ ...fields, updatedAt: at })
      .where(and(eq(calendarEvents.workspaceId, workspaceId), eq(calendarEvents.id, id))),
    ...statements,
    ...(moved ? [askAgain(event)] : []),
    ...recordPlanning(caller, { ...change, subjectAgentId: ownerAgentId, recordId: id }),
  ]);
  const { title, notes, location } = event;
  const changed =
    moved || fields.title !== title || fields.notes !== notes || fields.location !== location;
  await tellGuests(caller, id, { existing, removed, changed });
  return getEvent(caller, { id, agent: ownerAgentId });
}
