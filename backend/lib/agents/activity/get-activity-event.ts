import { notFound } from "../../api/not-found";
import type { Caller } from "../../teams/caller";
import { getAgentByRef } from "../get-agent-by-ref";
import { ACTIVITY_TYPES } from "./activity-event";
import type { ActivityEvent } from "./activity-event";
import { collectActivity } from "./collect-activity";

/** One event with its details, under the same access checks as the list (an event the viewer may not see is a 404). */
export async function getActivityEvent(
  caller: Caller,
  ref: string,
  eventId: string,
): Promise<ActivityEvent> {
  const agent = await getAgentByRef(caller, ref);
  const [prefix] = eventId.split(":");
  const type = ACTIVITY_TYPES.find((known) => known === prefix);
  if (!type) throw notFound();
  const events = await collectActivity(caller, agent, [type]);
  const event = events.find(({ id }) => id === eventId);
  if (!event) throw notFound();
  return event;
}
