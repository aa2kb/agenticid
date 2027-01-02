import { dayOf } from "@/lib/planning/day-of";
import { isoLocal } from "@/lib/planning/iso-local";

import { lastDay } from "../last-day";
import type { EventTimes } from "./event-row";

type ShownTimes = { start: string; end: string };

/** The start and end as the API shows them: instants in the calendar's zone, or the first and last day of an all-day event. */
export const shownTimes = ({ allDay, startsAt, endsAt }: EventTimes): ShownTimes =>
  allDay
    ? { start: dayOf(startsAt), end: lastDay(endsAt) }
    : { start: isoLocal(startsAt), end: isoLocal(endsAt) };
