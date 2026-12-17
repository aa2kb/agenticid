/** The event dialog's fields, and how they turn into what the Calendar API takes (and back). All times are Dubai time. */
import {
  addDays,
  dayOf,
  dayStart,
  isDay,
  isoLocal,
  parseInstant,
} from "./time";
import type { CalendarEventRecord, EventInput, Repeat } from "./types";

export type EventForm = {
  title: string;
  allDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  repeat: Repeat;
  guests: string;
  location: string;
  notes: string;
};

export const REPEAT_LABELS: Record<Repeat, string> = {
  none: "Does not repeat",
  daily: "Every day",
  weekly: "Every week",
  monthly: "Every month",
};

const pad = (n: number) => String(n).padStart(2, "0");
const timeOf = (instant: Date) => isoLocal(instant).slice(11, 16);

/** A new event: the day, starting at 09:00 for an hour unless a time was picked. */
export function blankForm(
  start: Date | null,
  opts: { allDay?: boolean; end?: Date | null; today: Date },
): EventForm {
  const first = start ?? opts.today;
  const startDate = dayOf(first);
  const picked = start && !opts.allDay && timeOf(start) !== "00:00";
  const begin = picked ? timeOf(start) : "09:00";
  const hour = Number(begin.slice(0, 2));
  const minute = begin.slice(3);
  const sameDayEnd =
    opts.end && dayOf(opts.end) === startDate && timeOf(opts.end) > begin
      ? timeOf(opts.end)
      : null;
  const finish =
    sameDayEnd ?? (hour >= 23 ? "23:59" : `${pad(hour + 1)}:${minute}`);
  return {
    title: "",
    allDay: Boolean(opts.allDay),
    startDate,
    startTime: begin,
    endDate: startDate,
    endTime: finish,
    repeat: "none",
    guests: "",
    location: "",
    notes: "",
  };
}

export function formFromEvent(event: CalendarEventRecord): EventForm {
  const guests = event.guests.map((g) => g.email).join(", ");
  const common = {
    title: event.title,
    repeat: event.repeat,
    guests,
    location: event.location,
    notes: event.notes,
  };
  if (event.allDay)
    return {
      ...common,
      allDay: true,
      startDate: event.start,
      endDate: event.end,
      startTime: "09:00",
      endTime: "10:00",
    };
  return {
    ...common,
    allDay: false,
    startDate: event.start.slice(0, 10),
    startTime: event.start.slice(11, 16),
    endDate: event.end.slice(0, 10),
    endTime: event.end.slice(11, 16),
  };
}

export const parseGuests = (text: string): string[] => [
  ...new Set(
    text
      .split(/[\s,;]+/)
      .map((g) => g.trim())
      .filter(Boolean),
  ),
];

export type FormResult =
  { ok: true; input: EventInput } | { ok: false; error: string };

/** Checks the form the way the API will, so the person sees the problem before saving. */
export function inputFromForm(form: EventForm): FormResult {
  const title = form.title.trim();
  if (!title) return { ok: false, error: "Enter an event title." };
  if (!isDay(form.startDate) || !isDay(form.endDate))
    return { ok: false, error: "Choose a start and an end date." };
  const common = {
    title,
    repeat: form.repeat,
    guests: parseGuests(form.guests),
    location: form.location.trim(),
    notes: form.notes.trim(),
  };
  if (form.allDay) {
    if (form.endDate < form.startDate)
      return { ok: false, error: "End must be after start." };
    return {
      ok: true,
      input: {
        ...common,
        allDay: true,
        start: form.startDate,
        end: form.endDate,
      },
    };
  }
  if (
    !/^\d{2}:\d{2}$/.test(form.startTime) ||
    !/^\d{2}:\d{2}$/.test(form.endTime)
  )
    return { ok: false, error: "Choose a start and an end time." };
  const start = `${form.startDate}T${form.startTime}:00+04:00`;
  const end = `${form.endDate}T${form.endTime}:00+04:00`;
  const a = parseInstant(start);
  const b = parseInstant(end);
  if (!a || !b || b.getTime() <= a.getTime())
    return { ok: false, error: "End must be after start." };
  return { ok: true, input: { ...common, allDay: false, start, end } };
}

/** The calendar's own record of an all-day event is inclusive; the grid wants the exclusive end. */
export const allDayBounds = (
  event: Pick<CalendarEventRecord, "start" | "end">,
) => ({ start: dayStart(event.start), end: dayStart(addDays(event.end, 1)) });

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const prettyDay = (day: string) =>
  dayFormat.format(new Date(`${day}T00:00:00Z`));

/** "Mon 14 Dec 2026, 09:00 to 10:00" (Dubai time), or the days an all-day event covers. */
export function describeWhen(
  event: Pick<CalendarEventRecord, "allDay" | "start" | "end">,
): string {
  if (event.allDay)
    return event.start === event.end
      ? `${prettyDay(event.start)}, all day`
      : `${prettyDay(event.start)} to ${prettyDay(event.end)}, all day`;
  const [sd, st] = [event.start.slice(0, 10), event.start.slice(11, 16)];
  const [ed, et] = [event.end.slice(0, 10), event.end.slice(11, 16)];
  return sd === ed
    ? `${prettyDay(sd)}, ${st} to ${et}`
    : `${prettyDay(sd)} ${st} to ${prettyDay(ed)} ${et}`;
}
