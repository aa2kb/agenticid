import { parseInstant } from "@/lib/planning/parse-instant";

import { invalidField } from "../invalid-field";
import type { EventTimes } from "./event-row";

type Sent = { start: string | undefined; end: string | undefined };
type Kept = Omit<EventTimes, "allDay">;

/** How long a new event takes when only its start was sent. */
const HOUR_MS = 60 * 60 * 1000;

function parseTime(field: "start" | "end", sent: string): Date {
  const time = parseInstant(sent);
  if (time) return time;
  const example = field === "start" ? "2026-12-14T09:00:00+04:00" : "2026-12-14T10:00:00+04:00";
  throw invalidField(field, `Use a date and time such as ${example}`);
}

/** The stored times of a timed event; `kept` is what an edit leaves as it was. An event that only gets a new start keeps its length. */
export function timedTimes(sent: Sent, kept?: Kept): Kept {
  const startsAt = sent.start === undefined ? kept?.startsAt : parseTime("start", sent.start);
  if (!startsAt) throw invalidField("start", "Give the start");
  const length = kept ? kept.endsAt.getTime() - kept.startsAt.getTime() : HOUR_MS;
  const endsAt =
    sent.end === undefined ? new Date(startsAt.getTime() + length) : parseTime("end", sent.end);
  if (endsAt <= startsAt) throw invalidField("end", "End must be after start");
  return { startsAt, endsAt };
}
