import { calendarEvents, calendarGuests } from "@schema";
import { and, eq, inArray } from "void/db";
import type { SQL } from "void/db";

import { db } from "@/server/database";

import type { GuestRow } from "./event-row";

type Invited = {
  workspaceId: string;
  agentId: string;
  response?: GuestRow["response"] | undefined;
};

/** The condition for events an agent was invited to; with a response only the ones answered like that. */
export function invitedTo({ workspaceId, agentId, response }: Invited): SQL {
  const eventIds = db
    .select({ id: calendarGuests.eventId })
    .from(calendarGuests)
    .where(
      and(
        eq(calendarGuests.workspaceId, workspaceId),
        eq(calendarGuests.agentId, agentId),
        response === undefined ? undefined : eq(calendarGuests.response, response),
      ),
    );
  return inArray(calendarEvents.id, eventIds);
}
