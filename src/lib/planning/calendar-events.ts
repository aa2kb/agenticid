/** Turns the API's events and task deadlines into what the stock Event Calendar draws. */
import type { CalendarEvent } from "@/components/reui/event-calendar/event-calendar-types";
import { addDays, dayStart } from "./time";
import type { CalendarEventRecord, TaskDeadline } from "./types";

export type CalendarData =
  | { kind: "event"; record: CalendarEventRecord }
  | { kind: "deadline"; deadline: TaskDeadline };

export const DEADLINE_COLOR = "var(--chart-2)";
const GUEST_COLOR = "var(--chart-3)";
const DECLINED_COLOR = "var(--muted-foreground)";

/** An event the agent organizes can be moved and resized; an invitation cannot (only the organizer changes it), nor can a repeating series (it opens in the edit form). */
export function eventToCalendar(
  record: CalendarEventRecord,
): CalendarEvent<CalendarData> {
  const editable = record.can.edit && record.repeat === "none";
  const span = record.allDay
    ? { start: dayStart(record.start), end: dayStart(addDays(record.end, 1)) }
    : { start: new Date(record.start), end: new Date(record.end) };
  return {
    id: record.id,
    title: record.title,
    ...span,
    allDay: record.allDay,
    recurrence: record.repeat === "none" ? undefined : { freq: record.repeat },
    color:
      record.role === "guest"
        ? record.response === "declined"
          ? DECLINED_COLOR
          : GUEST_COLOR
        : undefined,
    readOnly: !editable,
    data: { kind: "event", record },
  };
}

/** A task deadline: a read-only all-day chip on the due day, coloured apart from events. */
export function deadlineToCalendar(
  deadline: TaskDeadline,
): CalendarEvent<CalendarData> {
  return {
    id: `deadline:${deadline.taskId}`,
    title: `Due: ${deadline.title}`,
    start: dayStart(deadline.date),
    end: dayStart(addDays(deadline.date, 1)),
    allDay: true,
    color: DEADLINE_COLOR,
    readOnly: true,
    data: { kind: "deadline", deadline },
  };
}
