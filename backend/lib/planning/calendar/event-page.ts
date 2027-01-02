import { calendarEvents } from "@schema";
import { and, asc, eq, gt, lt, ne, or } from "void/db";
import type { SQL } from "void/db";

import { isoLocal } from "@/lib/planning/iso-local";
import { db } from "@/server/database";

import type { Caller } from "../../teams/caller";
import { pageOf } from "../../teams/page-of";
import type { PageQuery } from "../../teams/page-of";
import { resolveSubject } from "../access";
import type { AgentRef } from "../agent-ref";
import { subjectRef } from "../subject-ref";
import { describeEvents } from "./describe-events";
import type { CalendarEvent } from "./describe-events";
import { rangeOf } from "./range-of";

export type EventQuery = PageQuery & {
  agent?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
};
export type EventPage = {
  agent: AgentRef;
  events: CalendarEvent[];
  next: string | null;
  total: number;
  from: string;
  to: string;
};

const PAGE_SIZE = 100;

/** A page of the events in a range for one agent, earliest first; `visibleTo` picks which ones it sees. */
export async function eventPage(
  caller: Caller,
  query: EventQuery,
  visibleTo: (agentId: string) => SQL | undefined,
): Promise<EventPage> {
  const subject = await resolveSubject(caller, query.agent, "read");
  const { workspaceId } = caller;
  const { from, to } = rangeOf(query);
  const found = await db
    .select()
    .from(calendarEvents)
    .where(
      and(
        eq(calendarEvents.workspaceId, workspaceId),
        visibleTo(subject.id),
        lt(calendarEvents.startsAt, to),
        or(gt(calendarEvents.endsAt, from), ne(calendarEvents.repeat, "none")),
      ),
    )
    .orderBy(asc(calendarEvents.startsAt), asc(calendarEvents.id));
  const { items, next } = pageOf(found, query, PAGE_SIZE);
  const events = await describeEvents(workspaceId, items, subject);
  const range = { from: isoLocal(from), to: isoLocal(to) };
  return { agent: subjectRef(subject), events, next, total: found.length, ...range };
}
