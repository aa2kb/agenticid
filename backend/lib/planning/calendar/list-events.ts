import { calendarEvents } from "@schema";
import { eq, or } from "void/db";

import type { Caller } from "../../teams/caller";
import { eventPage } from "./event-page";
import type { EventPage, EventQuery } from "./event-page";
import { invitedTo } from "./invited-to";

/** Events of an agent's calendar in a range: the ones organized and the ones invited to. A repeating event comes once, from its first start. */
export async function listEvents(caller: Caller, query: EventQuery): Promise<EventPage> {
  const { workspaceId } = caller;
  return eventPage(caller, query, (agentId) =>
    or(eq(calendarEvents.ownerAgentId, agentId), invitedTo({ workspaceId, agentId })),
  );
}
