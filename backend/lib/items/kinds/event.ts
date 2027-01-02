import { calendarEvents, calendarGuests } from "@schema";
import { and, eq } from "void/db";

import { itemRef } from "@/lib/items/item-ref";
import { db } from "@/server/database";

import { notFound } from "../../api/not-found";
import { agentRowFor } from "../agent-row";
import { AREA_CRUMBS } from "../area-crumbs";
import type { ItemContext } from "../context";
import { isPlanner } from "../is-planner";
import type { KindItem } from "../item";
import { itemCrumb } from "../item-crumb";
import { queryText } from "../query-text";
import { utcMinute } from "../utc-minute";

type EventRow = typeof calendarEvents.$inferSelect;

const DAY_LENGTH = "2026-12-14".length;

const timeLine = ({ allDay, startsAt, endsAt }: EventRow): string =>
  allDay
    ? `${utcMinute(startsAt).slice(0, DAY_LENGTH)} (all day)`
    : `${utcMinute(startsAt)} to ${utcMinute(endsAt)}`;

async function loadEvent(workspaceId: string, id: string): Promise<EventRow> {
  const [event] = await db
    .select()
    .from(calendarEvents)
    .where(and(eq(calendarEvents.workspaceId, workspaceId), eq(calendarEvents.id, id)))
    .limit(1);
  if (!event) throw notFound();
  return event;
}

/** An event, for its organizer, its guests and whoever may open every calendar. */
export async function eventItem(ctx: ItemContext, id: string): Promise<KindItem> {
  const event = await loadEvent(ctx.workspaceId, id);
  const guests = await db
    .select({ agentId: calendarGuests.agentId })
    .from(calendarGuests)
    .where(and(eq(calendarGuests.workspaceId, ctx.workspaceId), eq(calendarGuests.eventId, id)));
  const viewer = ctx.caller.agentId;
  const invited = guests.some((guest) => guest.agentId === viewer);
  const party = Boolean(viewer) && (event.ownerAgentId === viewer || invited);
  if (!isPlanner(ctx) && !party) throw notFound();
  const owner = await agentRowFor(ctx, event.ownerAgentId);
  const parent = itemCrumb(`${owner.name}'s calendar`, itemRef("calendar", owner.id));
  return {
    title: event.title,
    subtitle: `Event on ${owner.name}'s calendar`,
    area: "calendar",
    nativePath: `/calendar${queryText({ agent: owner.slug })}`,
    parent,
    breadcrumbs: [AREA_CRUMBS.calendar, parent],
    details: [
      { label: "When", value: timeLine(event) },
      ...(event.location ? [{ label: "Where", value: event.location }] : []),
      { label: "Organizer", value: owner.name },
      { label: "Repeats", value: event.repeat },
      { label: "Guests", value: String(guests.length) },
      ...(event.notes ? [{ label: "Notes", value: event.notes }] : []),
    ],
    chips: [{ label: "calendar", value: owner.name }],
    comment: ctx.caller.admin || party,
  };
}
