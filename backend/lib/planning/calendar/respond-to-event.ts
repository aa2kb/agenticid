import { calendarGuests } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../../api/problem";
import type { Caller } from "../../teams/caller";
import { atomic } from "../../transaction";
import { resolveSubject } from "../access";
import { recordPlanning } from "../record";
import type { Target } from "../target";
import type { CalendarEvent } from "./describe-events";
import { getEvent } from "./get-event";
import { openEvent } from "./open-event";
import type { RESPONSES } from "./rules";

/** A guest answers an invitation. Answering again changes the answer. The organizer cannot answer its own event. */
export async function respondToEvent(
  caller: Caller,
  { id, agent }: Target,
  response: (typeof RESPONSES)[number],
): Promise<CalendarEvent> {
  const subject = await resolveSubject(caller, agent, "write");
  const { workspaceId } = caller;
  const event = await openEvent(workspaceId, { agentId: subject.id, eventId: id });
  if (event.ownerAgentId === subject.id) {
    throw new ApiProblemError(
      409,
      "organizer_cannot_respond",
      "You organize this event: there is nothing to answer",
    );
  }
  const at = new Date();
  const change = { target: "calendar_event", action: "responded", at } as const;
  await atomic([
    db
      .update(calendarGuests)
      .set({ response, respondedAt: at })
      .where(
        and(
          eq(calendarGuests.workspaceId, workspaceId),
          eq(calendarGuests.eventId, id),
          eq(calendarGuests.agentId, subject.id),
        ),
      ),
    ...recordPlanning(caller, { ...change, subjectAgentId: subject.id, recordId: id }),
  ]);
  return getEvent(caller, { id, agent: subject.id });
}
