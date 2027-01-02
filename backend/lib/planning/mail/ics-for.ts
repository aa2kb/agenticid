import { MAIL_DOMAIN } from "@/lib/brand";
import { dayOf } from "@/lib/planning/day-of";

import type { EventRow } from "../calendar/event-row";
import { foldLine } from "./fold-line";
import type { InviteKind } from "./invite-kind";

type Invitation = {
  kind: InviteKind;
  organizer: { name: string; address: string };
  guestEmail: string;
  /** The guest's own answer link. */
  link: string;
};

const SECOND_MS = 1000;

const stamp = (instant: Date): string =>
  instant
    .toISOString()
    .replaceAll(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");

const dateStamp = (instant: Date): string => dayOf(instant).replaceAll("-", "");

/** A text value (RFC 5545, 3.3.11): backslash, semicolon, comma and line break are escaped. */
const textValue = (text: string): string =>
  text.replaceAll(/[\\;,]/g, String.raw`\$&`).replaceAll(/\r?\n/g, String.raw`\n`);

/** A parameter value (RFC 5545, 3.2) has no escapes: separators need quotes around it, and it cannot hold a quote or a line break. */
function parameter(text: string): string {
  const value = text.replaceAll('"', "'").replaceAll(/[\r\n]+/g, " ");
  return /[:;,]/.test(value) ? `"${value}"` : value;
}

/** An all-day event ends, as it is stored, on the day after its last one: what the format asks for. */
function timeLines({ allDay, startsAt, endsAt }: EventRow): string[] {
  if (!allDay) return [`DTSTART:${stamp(startsAt)}`, `DTEND:${stamp(endsAt)}`];
  return [`DTSTART;VALUE=DATE:${dateStamp(startsAt)}`, `DTEND;VALUE=DATE:${dateStamp(endsAt)}`];
}

function eventLines(event: EventRow, invitation: Invitation): string[] {
  const { kind, organizer, guestEmail, link } = invitation;
  const cancel = kind === "cancel";
  const description = [event.notes, cancel ? "" : `Answer: ${link}`].filter(Boolean).join("\n\n");
  const sender = parameter(organizer.name || organizer.address);
  return [
    `UID:${event.id}@${MAIL_DOMAIN}`,
    `DTSTAMP:${stamp(new Date())}`,
    `SEQUENCE:${Math.floor(event.updatedAt.getTime() / SECOND_MS)}`,
    `SUMMARY:${textValue(event.title)}`,
    ...timeLines(event),
    ...(event.repeat === "none" ? [] : [`RRULE:FREQ=${event.repeat.toUpperCase()}`]),
    ...(event.location ? [`LOCATION:${textValue(event.location)}`] : []),
    `DESCRIPTION:${textValue(description)}`,
    `ORGANIZER;CN=${sender}:mailto:${organizer.address}`,
    ...(cancel ? [`ATTENDEE:mailto:${guestEmail}`] : []),
    `STATUS:${cancel ? "CANCELLED" : "CONFIRMED"}`,
  ];
}

/** The .ics file of the event. `PUBLISH` adds or updates it in a calendar app; `CANCEL` removes it. Answers are given on the link, not by the app. */
export function icsFor(event: EventRow, invitation: Invitation): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//AgenticID//Calendar//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${invitation.kind === "cancel" ? "CANCEL" : "PUBLISH"}`,
    "BEGIN:VEVENT",
    ...eventLines(event, invitation),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map((line) => `${foldLine(line)}\r\n`).join("");
}
