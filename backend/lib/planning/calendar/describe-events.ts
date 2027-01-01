import { agentsById } from "../../teams/agents-by-id";
import type { AgentLite } from "../../teams/agents-by-id";
import type { Subject } from "../access";
import { agentRef } from "../agent-ref";
import type { AgentRef } from "../agent-ref";
import type { EventRow, GuestRow } from "./event-row";
import { guestsOf } from "./guests-of";
import { shownTimes } from "./shown-times";

type Guest = Pick<GuestRow, "email" | "response" | "delivery"> & { agent: AgentRef | null };
/** An event as the API shows it to one agent. */
export type CalendarEvent = {
  id: string;
  title: string;
  notes: string;
  location: string;
  allDay: boolean;
  start: string;
  end: string;
  repeat: EventRow["repeat"];
  organizer: AgentRef | null;
  role: "organizer" | "guest";
  response: GuestRow["response"] | null;
  guests: Guest[];
  can: { edit: boolean; delete: boolean; respond: boolean };
  createdAt: string;
  updatedAt: string;
};
type People = ReadonlyMap<string, AgentLite>;
type Details = { guests: GuestRow[]; people: People };

const describeGuest = (guest: GuestRow, people: People): Guest => ({
  email: guest.email,
  agent: agentRef(people, guest.agentId),
  response: guest.response,
  delivery: guest.delivery,
});

function describeEvent(
  event: EventRow,
  subject: Subject,
  { guests, people }: Details,
): CalendarEvent {
  const own = event.ownerAgentId === subject.id;
  const invited = guests.find((guest) => guest.agentId === subject.id);
  const change = own && subject.write;
  return {
    id: event.id,
    title: event.title,
    notes: event.notes,
    location: event.location,
    allDay: event.allDay,
    ...shownTimes(event),
    repeat: event.repeat,
    organizer: agentRef(people, event.ownerAgentId),
    role: own ? "organizer" : "guest",
    response: invited?.response ?? null,
    guests: guests.map((guest) => describeGuest(guest, people)),
    can: {
      edit: change,
      delete: change,
      respond: invited !== undefined && subject.write,
    },
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString(),
  };
}

/** The events as the API shows them to one agent. */
export async function describeEvents(
  workspaceId: string,
  events: EventRow[],
  subject: Subject,
): Promise<CalendarEvent[]> {
  const eventIds = events.map((event) => event.id);
  const guests = await guestsOf(workspaceId, eventIds);
  const agentIds = [
    ...events.map((event) => event.ownerAgentId),
    ...guests.map((guest) => guest.agentId ?? ""),
  ];
  const people = await agentsById(workspaceId, agentIds);
  return events.map((event) => {
    const invited = guests.filter((guest) => guest.eventId === event.id);
    return describeEvent(event, subject, { guests: invited, people });
  });
}
