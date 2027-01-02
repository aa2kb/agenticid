import { dayOf } from "@/lib/planning/day-of";
import { dayStart } from "@/lib/planning/day-start";
import { parseRangeEdge } from "@/lib/planning/parse-range-edge";
import { DAY_MS } from "@/lib/planning/time-zone";

import { invalidField } from "../invalid-field";

type Sent = { from?: string | undefined; to?: string | undefined };
type Range = { from: Date; to: Date };

const RANGE_MAX_DAYS = 400;
const RANGE_DEFAULT_DAYS = 62;

function parseEdge(field: "from" | "to", sent: string): Date {
  const edge = parseRangeEdge(sent);
  if (edge) return edge;
  throw invalidField(
    field,
    "Use a day (2026-12-14) or a date and time with an offset (2026-12-14T09:00:00+04:00)",
  );
}

/** The range of an event list: from today for two months, unless the query says otherwise. */
export function rangeOf(sent: Sent): Range {
  const from = sent.from ? parseEdge("from", sent.from) : dayStart(dayOf(new Date()));
  const to = sent.to
    ? parseEdge("to", sent.to)
    : new Date(from.getTime() + RANGE_DEFAULT_DAYS * DAY_MS);
  if (to <= from) throw invalidField("to", "to must be after from");
  if (to.getTime() - from.getTime() > RANGE_MAX_DAYS * DAY_MS) {
    throw invalidField("to", `Ask for at most ${RANGE_MAX_DAYS} days at a time`);
  }
  return { from, to };
}
