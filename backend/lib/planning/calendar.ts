/**
 * Calendar events: create, read, change, delete, guests and their answers. One event belongs to one organizer agent.
 * A guest that is an agent of the workspace (matched by its mailbox address) sees the event as an invitation and
 * answers it; it never gets to change the organizer's event, and the invitation does not share the organizer's calendar.
 * Times: timed events are instants shown in Asia/Dubai, `end` exclusive; all-day events are days, `end` inclusive.
 * Changing when an event happens (start, end, all-day, repeat) asks every guest to answer again.
 */
import { agents, calendarEvents, calendarGuests, mailboxes } from "@schema";
import { and, asc, eq, gt, inArray, lt, ne, or } from "void/db";

import {
  addDays,
  dayOf,
  dayStart,
  DAY_MS,
  isDay,
  isoLocal,
  parseInstant,
  parseRangeEdge,
} from "@/lib/planning/time";
import { db } from "@/server/database";

import { ApiProblem, notFound } from "../api/problem";
import { newId } from "../ids";
import type { Caller } from "../teams/caller";
import { agentsById, page, runBatch } from "../teams/model";
import { resolveSubject } from "./access";
import type { Subject } from "./access";
import { mailGuests, newRsvpToken, recordDelivery } from "./invitations";
import { recordPlanning } from "./record";

export const REPEATS = ["none", "daily", "weekly", "monthly"] as const;
export const RESPONSES = ["accepted", "tentative", "declined"] as const;
export type Repeat = (typeof REPEATS)[number];
export type Response = "needs_response" | (typeof RESPONSES)[number];

export const TITLE_MAX = 200;
export const NOTES_MAX = 4000;
export const LOCATION_MAX = 500;
export const GUESTS_MAX = 50;
const SPAN_MAX_DAYS = 366;
const RANGE_MAX_DAYS = 400;
const RANGE_DEFAULT_DAYS = 62;

type EventRow = typeof calendarEvents.$inferSelect;
type GuestRow = typeof calendarGuests.$inferSelect;

const bad = (field: string, message: string): ApiProblem =>
  new ApiProblem(400, "invalid_request", `${field}: ${message}`);

/** The event as the API shows it to one subject. */
async function present(workspaceId: string, subject: Subject, rows: EventRow[]) {
  if (rows.length === 0) return [];
  const guests = await db
    .select()
    .from(calendarGuests)
    .where(
      and(
        eq(calendarGuests.workspaceId, workspaceId),
        inArray(
          calendarGuests.eventId,
          rows.map((r) => r.id),
        ),
      ),
    )
    .orderBy(asc(calendarGuests.invitedAt), asc(calendarGuests.email));
  const byEvent = new Map<string, GuestRow[]>();
  for (const g of guests) byEvent.set(g.eventId, [...(byEvent.get(g.eventId) ?? []), g]);
  const people = await agentsById(workspaceId, [
    ...rows.map((r) => r.ownerAgentId),
    ...guests.map((g) => g.agentId ?? ""),
  ]);
  const ref = (id: string): { id: string; slug: string; name: string } | null => {
    const a = people.get(id);
    return a ? { id: a.id, slug: a.slug, name: a.displayName } : null;
  };
  return rows.map((r) => {
    const own = r.ownerAgentId === subject.id;
    const list = byEvent.get(r.id) ?? [];
    const mine = list.find((g) => g.agentId === subject.id);
    return {
      id: r.id,
      title: r.title,
      notes: r.notes,
      location: r.location,
      allDay: r.allDay,
      start: r.allDay ? dayOf(r.startsAt) : isoLocal(r.startsAt),
      end: r.allDay ? dayOf(new Date(r.endsAt.getTime() - DAY_MS)) : isoLocal(r.endsAt),
      repeat: r.repeat,
      organizer: ref(r.ownerAgentId),
      role: own ? ("organizer" as const) : ("guest" as const),
      response: mine?.response ?? null,
      guests: list.map((g) => ({
        email: g.email,
        agent: g.agentId ? ref(g.agentId) : null,
        response: g.response,
        delivery: g.delivery,
      })),
      can: {
        edit: own && subject.write,
        delete: own && subject.write,
        respond: Boolean(mine) && subject.write,
      },
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    };
  });
}
export type CalendarEvent = Awaited<ReturnType<typeof present>>[number];

/** The event if the subject organizes it or is a guest of it; otherwise it does not exist for them. */
async function openEvent(workspaceId: string, subject: Subject, id: string): Promise<EventRow> {
  const [row] = await db
    .select()
    .from(calendarEvents)
    .where(and(eq(calendarEvents.workspaceId, workspaceId), eq(calendarEvents.id, id)))
    .limit(1);
  if (!row) throw notFound();
  if (row.ownerAgentId !== subject.id) {
    const [guest] = await db
      .select({ id: calendarGuests.id })
      .from(calendarGuests)
      .where(and(eq(calendarGuests.eventId, id), eq(calendarGuests.agentId, subject.id)))
      .limit(1);
    if (!guest) throw notFound();
  }
  return row;
}

async function oneEvent(workspaceId: string, subject: Subject, id: string) {
  return (await present(workspaceId, subject, [await openEvent(workspaceId, subject, id)]))[0]!;
}

function rangeOf(query: { from?: string | undefined; to?: string | undefined }): {
  from: Date;
  to: Date;
} {
  const from = query.from ? parseRangeEdge(query.from) : dayStart(dayOf(new Date()));
  if (!from) {
    throw bad(
      "from",
      "Use a day (2026-12-14) or a date and time with an offset (2026-12-14T09:00:00+04:00)",
    );
  }
  const to = query.to
    ? parseRangeEdge(query.to)
    : new Date(from.getTime() + RANGE_DEFAULT_DAYS * DAY_MS);
  if (!to) {
    throw bad(
      "to",
      "Use a day (2026-12-14) or a date and time with an offset (2026-12-14T09:00:00+04:00)",
    );
  }
  if (to <= from) throw bad("to", "to must be after from");
  if (to.getTime() - from.getTime() > RANGE_MAX_DAYS * DAY_MS) {
    throw bad("to", `Ask for at most ${RANGE_MAX_DAYS} days at a time`);
  }
  return { from, to };
}

type Query = {
  agent?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  cursor?: string | undefined;
  limit?: number | undefined;
};

/** Events of the subject's calendar in a range: the ones organized and the ones invited to. A repeating event comes once, from its first start. */
export async function listEvents(
  caller: Caller,
  query: Query & { role?: "organizer" | "guest" | undefined; response?: Response | undefined },
) {
  const subject = await resolveSubject(caller, query.agent, "read");
  const { from, to } = rangeOf(query);
  const guestOf = db
    .select({ id: calendarGuests.eventId })
    .from(calendarGuests)
    .where(
      and(
        eq(calendarGuests.workspaceId, caller.workspaceId),
        eq(calendarGuests.agentId, subject.id),
        ...(query.response ? [eq(calendarGuests.response, query.response as never)] : []),
      ),
    );
  const visible =
    query.role === "organizer"
      ? eq(calendarEvents.ownerAgentId, subject.id)
      : query.role === "guest"
        ? inArray(calendarEvents.id, guestOf)
        : or(eq(calendarEvents.ownerAgentId, subject.id), inArray(calendarEvents.id, guestOf));
  const rows = await db
    .select()
    .from(calendarEvents)
    .where(
      and(
        eq(calendarEvents.workspaceId, caller.workspaceId),
        visible,
        lt(calendarEvents.startsAt, to),
        or(gt(calendarEvents.endsAt, from), ne(calendarEvents.repeat, "none")),
      ),
    )
    .orderBy(asc(calendarEvents.startsAt), asc(calendarEvents.id));
  const { items, next } = page(rows, query.cursor, query.limit, 100);
  return {
    agent: { id: subject.id, slug: subject.slug, name: subject.name },
    events: await present(caller.workspaceId, subject, items),
    next,
    total: rows.length,
    from: isoLocal(from),
    to: isoLocal(to),
  };
}

/** Events the subject was invited to (it is not the organizer). `response` keeps one answer, such as needs_response. */
export const listInvitations = (
  caller: Caller,
  query: Query & { response?: Response | undefined },
) => listEvents(caller, { ...query, role: "guest" });

export async function getEvent(caller: Caller, id: string, agent?: string) {
  const subject = await resolveSubject(caller, agent, "read");
  return oneEvent(caller.workspaceId, subject, id);
}

export type Times = { allDay?: boolean; start?: string; end?: string };

/** Turns what was sent into stored times, keeping what an edit leaves out. Fails with a message naming the field. */
export function resolveTimes(
  input: Times,
  current?: EventRow,
): { allDay: boolean; startsAt: Date; endsAt: Date } {
  const allDay = input.allDay ?? current?.allDay ?? false;
  const switching = current !== undefined && allDay !== current.allDay;
  if (switching && (input.start === undefined || input.end === undefined)) {
    throw bad(
      input.start === undefined ? "start" : "end",
      "Send start and end together when you switch between all-day and timed",
    );
  }
  if (!current && input.start === undefined) throw bad("start", "Give the start");

  let startsAt: Date;
  let endsAt: Date;
  if (allDay) {
    const keptStart = current?.allDay ? dayOf(current.startsAt) : undefined;
    const keptEnd = current?.allDay
      ? dayOf(new Date(current.endsAt.getTime() - DAY_MS))
      : undefined;
    const start = input.start ?? keptStart!;
    if (!isDay(start)) throw bad("start", "An all-day event starts on a day, such as 2026-12-14");
    const end =
      input.end ??
      (input.start !== undefined && keptStart && keptEnd
        ? addDays(
            start,
            Math.round((dayStart(keptEnd).getTime() - dayStart(keptStart).getTime()) / DAY_MS),
          )
        : (keptEnd ?? start));
    if (!isDay(end)) {
      throw bad(
        "end",
        "An all-day event ends on a day, such as 2026-12-14 (the last day it covers)",
      );
    }
    if (end < start) throw bad("end", "End must be on or after start");
    startsAt = dayStart(start);
    endsAt = new Date(dayStart(end).getTime() + DAY_MS);
  } else {
    const start = input.start === undefined ? current!.startsAt : parseInstant(input.start);
    if (!start) throw bad("start", "Use a date and time such as 2026-12-14T09:00:00+04:00");
    let end: Date | null;
    if (input.end !== undefined) end = parseInstant(input.end);
    else if (current && !switching) {
      end =
        input.start === undefined
          ? current.endsAt
          : new Date(start.getTime() + (current.endsAt.getTime() - current.startsAt.getTime()));
    } else end = new Date(start.getTime() + 60 * 60 * 1000);
    if (!end) throw bad("end", "Use a date and time such as 2026-12-14T10:00:00+04:00");
    if (end <= start) throw bad("end", "End must be after start");
    startsAt = start;
    endsAt = end;
  }
  if (endsAt.getTime() - startsAt.getTime() > SPAN_MAX_DAYS * DAY_MS) {
    throw bad("end", `An event lasts at most ${SPAN_MAX_DAYS} days`);
  }
  return { allDay, startsAt, endsAt };
}

function cleanText(field: string, raw: string, max: number, required = false): string {
  const text = raw.trim();
  if (required && !text) throw bad(field, field === "title" ? "Enter a title" : "Required");
  if (text.length > max) throw bad(field, `At most ${max} characters`);
  // oxlint-disable-next-line no-control-regex -- refusing control characters is the purpose of this check
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) {
    throw bad(field, "No control characters");
  }
  if (field !== "notes" && /[\r\n]/.test(text)) throw bad(field, "No line breaks");
  return text;
}

const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;

/** Guest addresses, trimmed, lower-cased, without repeats. */
export function cleanGuests(raw: string[]): string[] {
  const emails: string[] = [];
  for (const entry of raw) {
    const email = entry.trim().toLowerCase();
    if (!EMAIL.test(email) || email.length > 254) {
      throw bad("guests", `"${entry.trim()}" is not an email address`);
    }
    if (!emails.includes(email)) emails.push(email);
  }
  if (emails.length > GUESTS_MAX) throw bad("guests", `At most ${GUESTS_MAX} guests`);
  return emails;
}

/** The agent each address belongs to in this workspace (active agents only). */
async function agentsByAddress(
  workspaceId: string,
  emails: string[],
): Promise<Map<string, string>> {
  if (emails.length === 0) return new Map();
  const rows = await db
    .select({ address: mailboxes.address, agentId: mailboxes.agentId })
    .from(mailboxes)
    .innerJoin(
      agents,
      and(eq(agents.workspaceId, mailboxes.workspaceId), eq(agents.id, mailboxes.agentId)),
    )
    .where(
      and(
        eq(mailboxes.workspaceId, workspaceId),
        inArray(mailboxes.address, emails),
        eq(agents.status, "active"),
      ),
    );
  return new Map(rows.map((r) => [r.address, r.agentId]));
}

async function ownAddresses(workspaceId: string, agentId: string): Promise<string[]> {
  return (
    await db
      .select({ address: mailboxes.address })
      .from(mailboxes)
      .where(and(eq(mailboxes.workspaceId, workspaceId), eq(mailboxes.agentId, agentId)))
  ).map((r) => r.address);
}

/** The row of a new guest: agents of the workspace see the event in their calendar; any other address is invited by email afterwards. */
function guestRow(
  workspaceId: string,
  eventId: string,
  email: string,
  agentId: string | null,
  at: Date,
) {
  return db.insert(calendarGuests).values({
    id: newId("cg"),
    workspaceId,
    eventId,
    email,
    agentId,
    delivery: agentId ? "agent" : "not_sent",
    rsvpToken: agentId ? null : newRsvpToken(),
    invitedAt: at,
  });
}

/** Mails the guests outside the workspace (never fails the change) and records who was reached. */
async function inviteOutside(
  caller: Caller,
  eventId: string,
  kind: "invite" | "update",
  only?: (g: GuestRow) => boolean,
): Promise<void> {
  const [event] = await db
    .select()
    .from(calendarEvents)
    .where(and(eq(calendarEvents.workspaceId, caller.workspaceId), eq(calendarEvents.id, eventId)))
    .limit(1);
  if (!event) return;
  const guests = (
    await db
      .select()
      .from(calendarGuests)
      .where(
        and(
          eq(calendarGuests.workspaceId, caller.workspaceId),
          eq(calendarGuests.eventId, eventId),
        ),
      )
  ).filter((g) => !g.agentId && (only ? only(g) : true));
  if (guests.length > 0) await recordDelivery(await mailGuests(caller, event, guests, kind));
}

export type EventInput = {
  title: string;
  notes?: string;
  location?: string;
  allDay?: boolean;
  start: string;
  end?: string;
  repeat?: Repeat;
  guests?: string[];
};
export type EventPatch = Partial<EventInput>;

export async function createEvent(caller: Caller, input: EventInput, agent?: string) {
  const subject = await resolveSubject(caller, agent, "write");
  const at = new Date();
  const times = resolveTimes(input);
  const id = newId("ce");
  const emails = cleanGuests(input.guests ?? []);
  const own = await ownAddresses(caller.workspaceId, subject.id);
  const self = emails.find((e) => own.includes(e));
  if (self) throw bad("guests", "You are the organizer: leave your own address out");
  const known = await agentsByAddress(caller.workspaceId, emails);
  await runBatch([
    db.insert(calendarEvents).values({
      id,
      workspaceId: caller.workspaceId,
      ownerAgentId: subject.id,
      title: cleanText("title", input.title, TITLE_MAX, true),
      notes: cleanText("notes", input.notes ?? "", NOTES_MAX),
      location: cleanText("location", input.location ?? "", LOCATION_MAX),
      ...times,
      repeat: input.repeat ?? "none",
      createdAt: at,
      updatedAt: at,
    }),
    ...emails.map((email) => guestRow(caller.workspaceId, id, email, known.get(email) ?? null, at)),
    ...recordPlanning(caller, {
      kind: "calendar",
      action: "created",
      subjectAgentId: subject.id,
      recordId: id,
      target: "calendar_event",
      at,
    }),
  ]);
  await inviteOutside(caller, id, "invite");
  return oneEvent(caller.workspaceId, subject, id);
}

/** Only the organizer changes an event; a guest is told so. */
async function ownedEvent(caller: Caller, id: string, agent: string | undefined) {
  const subject = await resolveSubject(caller, agent, "write");
  const row = await openEvent(caller.workspaceId, subject, id);
  if (row.ownerAgentId !== subject.id) {
    throw new ApiProblem(
      403,
      "guest_cannot_edit",
      "Only the organizer can change or delete this event",
    );
  }
  return { subject, row };
}

export async function updateEvent(caller: Caller, id: string, patch: EventPatch, agent?: string) {
  const { subject, row } = await ownedEvent(caller, id, agent);
  const at = new Date();
  const timed = patch.allDay !== undefined || patch.start !== undefined || patch.end !== undefined;
  const times = timed
    ? resolveTimes(patch, row)
    : { allDay: row.allDay, startsAt: row.startsAt, endsAt: row.endsAt };
  const repeat = patch.repeat ?? row.repeat;
  const moved =
    times.startsAt.getTime() !== row.startsAt.getTime() ||
    times.endsAt.getTime() !== row.endsAt.getTime() ||
    times.allDay !== row.allDay ||
    repeat !== row.repeat;

  const statements: unknown[] = [
    db
      .update(calendarEvents)
      .set({
        title:
          patch.title === undefined ? row.title : cleanText("title", patch.title, TITLE_MAX, true),
        notes: patch.notes === undefined ? row.notes : cleanText("notes", patch.notes, NOTES_MAX),
        location:
          patch.location === undefined
            ? row.location
            : cleanText("location", patch.location, LOCATION_MAX),
        ...times,
        repeat,
        updatedAt: at,
      })
      .where(and(eq(calendarEvents.workspaceId, caller.workspaceId), eq(calendarEvents.id, id))),
  ];

  const existing = await db
    .select()
    .from(calendarGuests)
    .where(and(eq(calendarGuests.workspaceId, caller.workspaceId), eq(calendarGuests.eventId, id)));
  let removed: GuestRow[] = [];
  if (patch.guests !== undefined) {
    const emails = cleanGuests(patch.guests);
    const own = await ownAddresses(caller.workspaceId, subject.id);
    if (emails.some((e) => own.includes(e))) {
      throw bad("guests", "You are the organizer: leave your own address out");
    }
    const known = await agentsByAddress(caller.workspaceId, emails);
    const kept = new Set(emails);
    for (const g of existing) {
      if (!kept.has(g.email)) {
        statements.push(db.delete(calendarGuests).where(eq(calendarGuests.id, g.id)));
      }
    }
    const had = new Set(existing.map((g) => g.email));
    for (const email of emails) {
      if (!had.has(email)) {
        statements.push(guestRow(caller.workspaceId, id, email, known.get(email) ?? null, at));
      }
    }
    removed = existing.filter((g) => !kept.has(g.email));
  }
  if (moved) {
    statements.push(
      db
        .update(calendarGuests)
        .set({ response: "needs_response", respondedAt: null })
        .where(
          and(eq(calendarGuests.workspaceId, caller.workspaceId), eq(calendarGuests.eventId, id)),
        ),
    );
  }
  statements.push(
    ...recordPlanning(caller, {
      kind: "calendar",
      action: moved ? "rescheduled" : "updated",
      subjectAgentId: subject.id,
      recordId: id,
      target: "calendar_event",
      at,
    }),
  );
  await runBatch(statements);
  // What the guests were told: a change to what the event is or when it happens, a new or failed invitation, a cancellation for removed guests.
  const changed =
    moved ||
    (patch.title !== undefined && patch.title.trim() !== row.title) ||
    (patch.notes !== undefined && patch.notes.trim() !== row.notes) ||
    (patch.location !== undefined && patch.location.trim() !== row.location);
  const [fresh] = await db
    .select()
    .from(calendarEvents)
    .where(and(eq(calendarEvents.workspaceId, caller.workspaceId), eq(calendarEvents.id, id)))
    .limit(1);
  const reached = removed.filter((g) => !g.agentId && g.delivery === "emailed");
  if (fresh && reached.length > 0) await mailGuests(caller, fresh, reached, "cancel");
  await inviteOutside(caller, id, "invite", (g) => g.delivery !== "emailed");
  if (changed) {
    await inviteOutside(
      caller,
      id,
      "update",
      (g) =>
        g.delivery === "emailed" && existing.some((e) => e.id === g.id && e.delivery === "emailed"),
    );
  }
  return oneEvent(caller.workspaceId, subject, id);
}

/** Deleting removes the event, every occurrence of a repeating one, and the invitations. */
export async function deleteEvent(caller: Caller, id: string, agent?: string) {
  const { subject, row } = await ownedEvent(caller, id, agent);
  const at = new Date();
  const told = (
    await db
      .select()
      .from(calendarGuests)
      .where(
        and(eq(calendarGuests.workspaceId, caller.workspaceId), eq(calendarGuests.eventId, id)),
      )
  ).filter((g) => !g.agentId && g.delivery === "emailed");
  await runBatch([
    db
      .delete(calendarGuests)
      .where(
        and(eq(calendarGuests.workspaceId, caller.workspaceId), eq(calendarGuests.eventId, id)),
      ),
    db
      .delete(calendarEvents)
      .where(and(eq(calendarEvents.workspaceId, caller.workspaceId), eq(calendarEvents.id, id))),
    ...recordPlanning(caller, {
      kind: "calendar",
      action: "deleted",
      subjectAgentId: subject.id,
      recordId: id,
      target: "calendar_event",
      at,
    }),
  ]);
  if (told.length > 0) await mailGuests(caller, row, told, "cancel");
  return { id, repeat: row.repeat, occurrencesRemoved: row.repeat !== "none" };
}

/** A guest answers an invitation. Answering again changes the answer. The organizer cannot answer its own event. */
export async function respondToEvent(
  caller: Caller,
  id: string,
  response: (typeof RESPONSES)[number],
  agent?: string,
) {
  const subject = await resolveSubject(caller, agent, "write");
  const row = await openEvent(caller.workspaceId, subject, id);
  if (row.ownerAgentId === subject.id) {
    throw new ApiProblem(
      409,
      "organizer_cannot_respond",
      "You organize this event: there is nothing to answer",
    );
  }
  const at = new Date();
  await runBatch([
    db
      .update(calendarGuests)
      .set({ response, respondedAt: at })
      .where(
        and(
          eq(calendarGuests.workspaceId, caller.workspaceId),
          eq(calendarGuests.eventId, id),
          eq(calendarGuests.agentId, subject.id),
        ),
      ),
    ...recordPlanning(caller, {
      kind: "calendar",
      action: "responded",
      subjectAgentId: subject.id,
      recordId: id,
      target: "calendar_event",
      at,
    }),
  ]);
  return oneEvent(caller.workspaceId, subject, id);
}

/** Events of one agent for the profile's activity: used by the activity reader, which has already decided who may see them. */
export async function eventExists(
  workspaceId: string,
  ids: string[],
): Promise<Map<string, { title: string; ownerAgentId: string }>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({
      id: calendarEvents.id,
      title: calendarEvents.title,
      ownerAgentId: calendarEvents.ownerAgentId,
    })
    .from(calendarEvents)
    .where(and(eq(calendarEvents.workspaceId, workspaceId), inArray(calendarEvents.id, ids)));
  return new Map(rows.map((r) => [r.id, r]));
}
