import { calendarEvents } from "@schema";

import { db } from "@/server/database";

import { newId } from "../../ids";
import type { Caller } from "../../teams/caller";
import { atomic } from "../../transaction";
import { resolveSubject } from "../access";
import { recordPlanning } from "../record";
import { cleanEventText } from "./clean-event-text";
import type { CalendarEvent } from "./describe-events";
import type { EventRow } from "./event-row";
import { eventTimes } from "./event-times";
import type { SentTimes } from "./event-times";
import { getEvent } from "./get-event";
import { guestInsert } from "./guest-insert";
import { inviteOutside } from "./invite-outside";
import { invitedGuests } from "./invited-guests";

/** What may be sent for an event; what is left out takes its default, or stays as it is. */
export type EventFields = SentTimes & {
  title?: string | undefined;
  notes?: string | undefined;
  location?: string | undefined;
  repeat?: EventRow["repeat"] | undefined;
  guests?: string[] | undefined;
};
type NewEvent = EventFields & { title: string; start: string };

/** A new event, organized by the agent the call is about; its guests are invited. */
export async function createEvent(
  caller: Caller,
  input: NewEvent,
  agent?: string,
): Promise<CalendarEvent> {
  const subject = await resolveSubject(caller, agent, "write");
  const { workspaceId } = caller;
  const times = eventTimes(input);
  const guests = await invitedGuests({ workspaceId, agentId: subject.id }, input.guests ?? []);
  const id = newId("ce");
  const at = new Date();
  const change = { target: "calendar_event", action: "created", at } as const;
  await atomic([
    db.insert(calendarEvents).values({
      id,
      workspaceId,
      ownerAgentId: subject.id,
      title: cleanEventText.title(input.title),
      notes: cleanEventText.notes(input.notes ?? ""),
      location: cleanEventText.location(input.location ?? ""),
      ...times,
      repeat: input.repeat ?? "none",
      createdAt: at,
      updatedAt: at,
    }),
    ...guests.map((guest) => guestInsert(guest, { workspaceId, eventId: id, at })),
    ...recordPlanning(caller, { ...change, subjectAgentId: subject.id, recordId: id }),
  ]);
  await inviteOutside(caller, id, { kind: "invite" });
  return getEvent(caller, { id, agent: subject.id });
}
