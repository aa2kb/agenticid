import { readList } from "../flags/read-list";
import { readSwitch } from "../flags/read-switch";
import { readText } from "../flags/read-text";
import type { Context } from "../types";

type GivenEvent = {
  title: string | undefined;
  start: string | undefined;
  end: string | undefined;
  allDay: boolean | undefined;
  repeat: string | undefined;
  guests: readonly string[] | undefined;
  location: string | undefined;
  notes: string | undefined;
};

/** Reads what was said about an event. */
export function readEvent(context: Context): GivenEvent {
  const hasGuests = context.parsed.flags.guest !== undefined;
  return {
    title: readText(context, "title"),
    start: readText(context, "start"),
    end: readText(context, "end"),
    allDay: readSwitch(context, "all-day"),
    repeat: readText(context, "repeat"),
    guests: hasGuests ? readList(context, "guest") : undefined,
    location: readText(context, "location"),
    notes: readText(context, "notes"),
  };
}
