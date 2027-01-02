import { ApiProblemError } from "../../api/problem";
import type { Caller } from "../../teams/caller";
import { resolveSubject } from "../access";
import type { Target } from "../target";
import type { EventRow } from "./event-row";
import { openEvent } from "./open-event";

/** The event, for the agent that organizes it. Only the organizer changes an event; a guest is told so. */
export async function ownedEvent(caller: Caller, { id, agent }: Target): Promise<EventRow> {
  const subject = await resolveSubject(caller, agent, "write");
  const event = await openEvent(caller.workspaceId, { agentId: subject.id, eventId: id });
  if (event.ownerAgentId !== subject.id) {
    throw new ApiProblemError(
      403,
      "guest_cannot_edit",
      "Only the organizer can change or delete this event",
    );
  }
  return event;
}
