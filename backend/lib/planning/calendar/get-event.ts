import { notFound } from "../../api/not-found";
import type { Caller } from "../../teams/caller";
import { resolveSubject } from "../access";
import type { Target } from "../target";
import { describeEvents } from "./describe-events";
import type { CalendarEvent } from "./describe-events";
import { openEvent } from "./open-event";

/** One event the agent organizes or was invited to. */
export async function getEvent(caller: Caller, { id, agent }: Target): Promise<CalendarEvent> {
  const subject = await resolveSubject(caller, agent, "read");
  const event = await openEvent(caller.workspaceId, { agentId: subject.id, eventId: id });
  const [described] = await describeEvents(caller.workspaceId, [event], subject);
  if (!described) throw notFound();
  return described;
}
