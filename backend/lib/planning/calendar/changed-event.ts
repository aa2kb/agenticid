import { cleanEventText } from "./clean-event-text";
import type { EventFields } from "./create-event";
import type { EventRow } from "./event-row";
import { eventTimes } from "./event-times";

type Changed = Pick<
  EventRow,
  "title" | "notes" | "location" | "repeat" | "allDay" | "startsAt" | "endsAt"
>;

/** The event's fields after a change; the times are checked before the texts. */
export function changedEvent(event: EventRow, patch: EventFields): Changed {
  const { allDay, start, end, title, notes, location } = patch;
  const timed = allDay !== undefined || start !== undefined || end !== undefined;
  const times = timed
    ? eventTimes({ allDay, start, end }, event)
    : { allDay: event.allDay, startsAt: event.startsAt, endsAt: event.endsAt };
  return {
    title: title === undefined ? event.title : cleanEventText.title(title),
    notes: notes === undefined ? event.notes : cleanEventText.notes(notes),
    location: location === undefined ? event.location : cleanEventText.location(location),
    ...times,
    repeat: patch.repeat ?? event.repeat,
  };
}
