import { dayOf } from "@/lib/planning/day-of";
import { OFFSET_LABEL, TIME_ZONE } from "@/lib/planning/time-zone";

import type { EventRow } from "../calendar/event-row";
import { lastDay } from "../last-day";

type Happening = Pick<EventRow, "allDay" | "startsAt" | "endsAt" | "repeat">;

const dateText = (instant: Date): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(instant);
const timeText = (instant: Date): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(instant);
const dayText = (day: string): string => dateText(new Date(`${day}T12:00:00Z`));

function allDayText({ startsAt, endsAt }: Happening): string {
  const first = dayOf(startsAt);
  const last = lastDay(endsAt);
  const days = first === last ? dayText(first) : `${dayText(first)} to ${dayText(last)}`;
  return `${days} (all day)`;
}

function timedText({ startsAt, endsAt }: Happening): string {
  const sameDay = dayOf(startsAt) === dayOf(endsAt) || endsAt <= startsAt;
  const end = sameDay ? timeText(endsAt) : `${dateText(endsAt)}, ${timeText(endsAt)}`;
  return `${dateText(startsAt)}, ${timeText(startsAt)} to ${end} (Dubai time, ${OFFSET_LABEL})`;
}

/** When the event happens, in words, in Dubai time. */
export function whenText(event: Happening): string {
  const text = event.allDay ? allDayText(event) : timedText(event);
  return event.repeat === "none" ? text : `${text}. Repeats ${event.repeat}`;
}
