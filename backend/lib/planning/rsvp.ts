/**
 * The answer link of a guest outside the workspace: `/rsvp/<token>`. The token belongs to one guest of one event and opens
 * that event and nothing else (no calendar, no other guests, no workspace data). Anyone holding the link can answer for the
 * guest; it ends when the event is deleted or the guest is removed from it.
 */
import { agents, calendarEvents, calendarGuests } from "@schema";
import { and, eq } from "void/db";

import { dayOf, DAY_MS, isoLocal } from "@/lib/planning/time";
import { db } from "@/server/database";

import { ApiProblem, notFound } from "../api/problem";
import { publicBrand } from "../workspace/branding";
import { RESPONSES } from "./calendar";
import { whenText } from "./invitations";

const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;

async function find(token: string) {
  if (!TOKEN.test(token)) throw notFound();
  const [row] = await db
    .select({ guest: calendarGuests, event: calendarEvents, organizer: agents.displayName })
    .from(calendarGuests)
    .innerJoin(
      calendarEvents,
      and(
        eq(calendarEvents.workspaceId, calendarGuests.workspaceId),
        eq(calendarEvents.id, calendarGuests.eventId),
      ),
    )
    .innerJoin(
      agents,
      and(
        eq(agents.workspaceId, calendarEvents.workspaceId),
        eq(agents.id, calendarEvents.ownerAgentId),
      ),
    )
    .where(eq(calendarGuests.rsvpToken, token))
    .limit(1);
  if (!row) throw notFound();
  return row;
}

export type RsvpView = Awaited<ReturnType<typeof view>>;

const view = async (row: Awaited<ReturnType<typeof find>>) => ({
  branding: await publicBrand(row.event.workspaceId),
  title: row.event.title,
  organizer: row.organizer,
  when: whenText(row.event),
  allDay: row.event.allDay,
  start: row.event.allDay ? dayOf(row.event.startsAt) : isoLocal(row.event.startsAt),
  end: row.event.allDay
    ? dayOf(new Date(row.event.endsAt.getTime() - DAY_MS))
    : isoLocal(row.event.endsAt),
  repeat: row.event.repeat,
  location: row.event.location,
  notes: row.event.notes,
  guest: row.guest.email,
  response: row.guest.response,
});

/** The event for the guest holding `token`. */
export async function rsvpView(token: string) {
  return view(await find(token));
}

/** The guest answers (again). */
export async function rsvpAnswer(token: string, response: unknown) {
  if (typeof response !== "string" || !(RESPONSES as readonly string[]).includes(response)) {
    throw new ApiProblem(400, "invalid_request", `response: use ${RESPONSES.join(", ")}`);
  }
  const row = await find(token);
  await db
    .update(calendarGuests)
    .set({ response: response as (typeof RESPONSES)[number], respondedAt: new Date() })
    .where(eq(calendarGuests.id, row.guest.id));
  return view(await find(token));
}
