import { DAY_MS } from "@/lib/planning/time-zone";

import { invalidField } from "../invalid-field";
import { allDayTimes } from "./all-day-times";
import type { EventTimes } from "./event-row";
import { timedTimes } from "./timed-times";

/** What may be sent about when an event happens. */
export type SentTimes = {
  allDay?: boolean | undefined;
  start?: string | undefined;
  end?: string | undefined;
};

const SPAN_MAX_DAYS = 366;

/** The times an edit can keep: none when it switches between all-day and timed, which needs a new start and end. */
function keptTimes({ allDay, start, end }: SentTimes, current: EventTimes): EventTimes | undefined {
  if (current.allDay === allDay) return current;
  if (start !== undefined && end !== undefined) return undefined;
  throw invalidField(
    start === undefined ? "start" : "end",
    "Send start and end together when you switch between all-day and timed",
  );
}

/** Turns what was sent into stored times, keeping what an edit leaves out. Fails with a message naming the field. */
export function eventTimes(sent: SentTimes, current?: EventTimes): EventTimes {
  const { start, end } = sent;
  const allDay = sent.allDay ?? current?.allDay ?? false;
  const kept = current && keptTimes({ allDay, start, end }, current);
  const times = allDay ? allDayTimes({ start, end }, kept) : timedTimes({ start, end }, kept);
  if (times.endsAt.getTime() - times.startsAt.getTime() > SPAN_MAX_DAYS * DAY_MS) {
    throw invalidField("end", `An event lasts at most ${SPAN_MAX_DAYS} days`);
  }
  return { allDay, ...times };
}
