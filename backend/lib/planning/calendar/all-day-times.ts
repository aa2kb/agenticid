import { dayOf } from "@/lib/planning/day-of";
import { dayStart } from "@/lib/planning/day-start";
import { isDay } from "@/lib/planning/is-day";
import { DAY_MS } from "@/lib/planning/time-zone";

import { invalidField } from "../invalid-field";
import { lastDay } from "../last-day";
import type { EventTimes } from "./event-row";

type Sent = { start: string | undefined; end: string | undefined };
type Kept = Omit<EventTimes, "allDay">;

/** The last day when only the start was sent: a moved event keeps its length, a new one covers one day. */
function defaultEnd(start: string, kept: Kept | undefined): string {
  if (!kept) return start;
  const length = kept.endsAt.getTime() - kept.startsAt.getTime();
  return lastDay(new Date(dayStart(start).getTime() + length));
}

/** The stored times of an all-day event; `kept` is what an edit leaves as it was. */
export function allDayTimes(sent: Sent, kept?: Kept): Kept {
  const start = sent.start ?? (kept && dayOf(kept.startsAt));
  if (start === undefined) throw invalidField("start", "Give the start");
  if (!isDay(start)) {
    throw invalidField("start", "An all-day event starts on a day, such as 2026-12-14");
  }
  const end = sent.end ?? defaultEnd(start, kept);
  if (!isDay(end)) {
    throw invalidField(
      "end",
      "An all-day event ends on a day, such as 2026-12-14 (the last day it covers)",
    );
  }
  if (end < start) throw invalidField("end", "End must be on or after start");
  return { startsAt: dayStart(start), endsAt: new Date(dayStart(end).getTime() + DAY_MS) };
}
