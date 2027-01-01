import { calendarEvents, calendarGuests } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import type { Caller } from "../../teams/caller";
import { atomic } from "../../transaction";
import { mailGuests } from "../mail/mail-guests";
import { recordPlanning } from "../record";
import type { Target } from "../target";
import type { EventRow } from "./event-row";
import { guestsOf } from "./guests-of";
import { ownedEvent } from "./owned-event";

type DeletedEvent = { id: string; repeat: EventRow["repeat"]; occurrencesRemoved: boolean };

/** Deleting removes the event, every occurrence of a repeating one, and the invitations. */
export async function deleteEvent(caller: Caller, target: Target): Promise<DeletedEvent> {
  const event = await ownedEvent(caller, target);
  const { id, workspaceId, ownerAgentId, repeat } = event;
  const everyone = await guestsOf(workspaceId, [id]);
  const guests = everyone.filter((guest) => !guest.agentId && guest.delivery === "emailed");
  const change = { target: "calendar_event", action: "deleted", at: new Date() } as const;
  await atomic([
    db
      .delete(calendarGuests)
      .where(and(eq(calendarGuests.workspaceId, workspaceId), eq(calendarGuests.eventId, id))),
    db
      .delete(calendarEvents)
      .where(and(eq(calendarEvents.workspaceId, workspaceId), eq(calendarEvents.id, id))),
    ...recordPlanning(caller, { ...change, subjectAgentId: ownerAgentId, recordId: id }),
  ]);
  if (guests.length > 0) await mailGuests(caller, event, { guests, kind: "cancel" });
  return { id, repeat, occurrencesRemoved: repeat !== "none" };
}
