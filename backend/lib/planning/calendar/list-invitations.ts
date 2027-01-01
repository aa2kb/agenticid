import type { Caller } from "../../teams/caller";
import { eventPage } from "./event-page";
import type { EventPage, EventQuery } from "./event-page";
import type { GuestRow } from "./event-row";
import { invitedTo } from "./invited-to";

type InvitationQuery = EventQuery & { response?: GuestRow["response"] | undefined };

/** Events the agent was invited to (it is not the organizer). `response` keeps one answer, such as needs_response. */
export async function listInvitations(caller: Caller, query: InvitationQuery): Promise<EventPage> {
  const { workspaceId } = caller;
  const { response } = query;
  return eventPage(caller, query, (agentId) => invitedTo({ workspaceId, agentId, response }));
}
