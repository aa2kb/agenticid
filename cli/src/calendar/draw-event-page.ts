import type { CalendarEvent } from "@/lib/api/operations";

import { describeNextPage } from "../output/describe-next-page";
import { drawList } from "../output/draw-list";
import { writeTime } from "../output/write-time";

function drawEvent({ id, allDay, start, title, repeat, role, response }: CalendarEvent): string[] {
  return [
    id,
    allDay ? `${start} (all day)` : writeTime(start),
    title,
    repeat === "none" ? "" : repeat,
    role === "guest" ? `guest: ${response ?? "none"}` : "organizer",
  ];
}

type EventPage = { events: readonly CalendarEvent[]; next: string | null };

/** Draws one page of events. */
export function drawEventPage(page: EventPage): string {
  const rows = page.events.map((event) => drawEvent(event));
  const header = ["ID", "WHEN", "TITLE", "REPEAT", "YOU"];
  return drawList({ rows, header, empty: "No events" }) + describeNextPage(page);
}
