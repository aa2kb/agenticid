/**
 * Invitations by email for guests outside the workspace . The mail comes from the organizer's own
 * mailbox through the normal sending path, so it shows in the organizer's Sent mail and counts in its sending limit. One
 * message per guest, so nobody sees another guest's address, each with the guest's own answer link
 * (`/rsvp/<token>`, backend/lib/planning/rsvp.ts) and an .ics file that adds the event to any calendar app.
 *
 * Sending never fails the calendar change: the event is saved first, then each guest is marked `emailed` or `failed`.
 * A change is mailed once: a guest already `emailed` hears again only when the event itself changed, and a `failed` guest is
 * tried again on the next edit of the event. An invitation is never sent twice for the same state.
 */
import { calendarGuests, workspaces } from "@schema";
import type { calendarEvents } from "@schema";
import { eq, inArray } from "void/db";

import { APP_URL, MAIL_DOMAIN } from "@/lib/brand";
import { addDays, DAY_MS, dayOf, OFFSET_LABEL, TIME_ZONE } from "@/lib/planning/time";
import { db } from "@/server/database";

import type { Actor } from "../keys/actor";
import { MAIL_SELF } from "../keys/scopes";
import { senderOf } from "../mail/own";
import { sendMail } from "../mail/send";
import { agentsById } from "../teams/agents-by-id";
import type { Caller } from "../teams/caller";
import { publicBrand } from "../workspace/branding";
import { invitationHtml } from "../workspace/invitation";

type EventRow = typeof calendarEvents.$inferSelect;
type GuestRow = typeof calendarGuests.$inferSelect;
export type InviteKind = "invite" | "update" | "cancel";

/** A fresh answer link secret: 192 random bits, URL-safe. */
export function newRsvpToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

export const rsvpLink = (token: string): string => `${APP_URL}/rsvp/${token}`;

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
const dayText = (day: string): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${day}T12:00:00Z`));

/** When the event happens, in words, in Dubai time. */
export function whenText(
  event: Pick<EventRow, "allDay" | "startsAt" | "endsAt" | "repeat">,
): string {
  let text: string;
  if (event.allDay) {
    const first = dayOf(event.startsAt);
    const last = dayOf(new Date(event.endsAt.getTime() - DAY_MS));
    text =
      first === last
        ? `${dayText(first)} (all day)`
        : `${dayText(first)} to ${dayText(last)} (all day)`;
  } else if (
    dayOf(event.startsAt) === dayOf(event.endsAt) ||
    event.endsAt.getTime() - event.startsAt.getTime() <= 0
  ) {
    text = `${dateText(event.startsAt)}, ${timeText(event.startsAt)} to ${timeText(event.endsAt)} (Dubai time, ${OFFSET_LABEL})`;
  } else {
    text = `${dateText(event.startsAt)}, ${timeText(event.startsAt)} to ${dateText(event.endsAt)}, ${timeText(event.endsAt)} (Dubai time, ${OFFSET_LABEL})`;
  }
  return event.repeat === "none" ? text : `${text}. Repeats ${event.repeat}`;
}

const stamp = (instant: Date): string =>
  instant
    .toISOString()
    .replaceAll(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
const compact = (day: string): string => day.replaceAll("-", "");
/** A text value (RFC 5545, 3.3.11): backslash, semicolon, comma and line break are escaped. */
const escape = (text: string): string =>
  text.replaceAll(/[\\;,]/g, String.raw`\$&`).replaceAll(/\r?\n/g, String.raw`\n`);
/** A parameter value (RFC 5545, 3.2) has no escapes: separators need quotes around it, and it cannot hold a quote or a line break. */
const parameter = (text: string): string => {
  const value = text.replaceAll('"', "'").replaceAll(/[\r\n]+/g, " ");
  return /[:;,]/.test(value) ? `"${value}"` : value;
};

/** Folds a content line to 75 bytes, as the iCalendar format asks (continuation lines start with a space). */
function fold(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = new TextEncoder().encode(ch).length;
    if (bytes + size > (out.length === 0 ? 75 : 74)) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.map((part, i) => (i === 0 ? part : ` ${part}`));
}

/** The .ics file of the event. `PUBLISH` adds or updates it in a calendar app; `CANCEL` removes it. Answers are given on the link, not by the app. */
export function icsFor(
  event: EventRow,
  organizer: { name: string; address: string },
  kind: InviteKind,
  guestEmail: string,
  link: string,
): string {
  const cancel = kind === "cancel";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//AgenticID//Calendar//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${cancel ? "CANCEL" : "PUBLISH"}`,
    "BEGIN:VEVENT",
    `UID:${event.id}@${MAIL_DOMAIN}`,
    `DTSTAMP:${stamp(new Date())}`,
    `SEQUENCE:${Math.floor(event.updatedAt.getTime() / 1000)}`,
    `SUMMARY:${escape(event.title)}`,
    event.allDay
      ? `DTSTART;VALUE=DATE:${compact(dayOf(event.startsAt))}`
      : `DTSTART:${stamp(event.startsAt)}`,
    event.allDay
      ? `DTEND;VALUE=DATE:${compact(addDays(dayOf(new Date(event.endsAt.getTime() - DAY_MS)), 1))}`
      : `DTEND:${stamp(event.endsAt)}`,
    ...(event.repeat === "none" ? [] : [`RRULE:FREQ=${event.repeat.toUpperCase()}`]),
    ...(event.location ? [`LOCATION:${escape(event.location)}`] : []),
    `DESCRIPTION:${escape([event.notes, cancel ? "" : `Answer: ${link}`].filter(Boolean).join("\n\n"))}`,
    `ORGANIZER;CN=${parameter(organizer.name || organizer.address)}:mailto:${organizer.address}`,
    ...(cancel ? [`ATTENDEE:mailto:${guestEmail}`] : []),
    `STATUS:${cancel ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.flatMap(fold).join("\r\n")}\r\n`;
}

function base64(text: string): string {
  let binary = "";
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** The subject and plain-text body of one message. */
export function messageFor(
  event: EventRow,
  organizerName: string,
  kind: InviteKind,
  link: string,
): { subject: string; text: string } {
  const when = whenText(event);
  const details = [
    `When: ${when}`,
    ...(event.location ? [`Where: ${event.location}`] : []),
    ...(event.notes ? ["", event.notes] : []),
  ];
  if (kind === "cancel") {
    return {
      subject: `Canceled: ${event.title}`,
      text: [
        `${organizerName} canceled "${event.title}".`,
        "",
        ...details,
        "",
        "The event no longer appears in the invitation link.",
      ].join("\n"),
    };
  }
  const lead =
    kind === "invite"
      ? `${organizerName} invited you to "${event.title}".`
      : `${organizerName} changed "${event.title}". Please answer again.`;
  return {
    subject: `${kind === "invite" ? "Invitation" : "Updated invitation"}: ${event.title}`,
    text: [
      lead,
      "",
      ...details,
      "",
      `Accept, tentatively accept or decline here: ${link}`,
      "",
      "The link is yours alone and opens only this event. The attached .ics file adds it to your calendar app.",
    ].join("\n"),
  };
}

/**
 * Mails `kind` to each guest from the organizer's mailbox. Returns what happened per guest id; never throws.
 * Guests that are agents of the workspace are not mailed (they have the event in their own calendar).
 */
export async function mailGuests(
  caller: Caller,
  event: EventRow,
  guests: GuestRow[],
  kind: InviteKind,
): Promise<Map<string, "emailed" | "failed">> {
  const result = new Map<string, "emailed" | "failed">();
  const outside = guests.filter((g) => !g.agentId);
  if (outside.length === 0) return result;
  const [workspace] = await db
    .select({ slug: workspaces.slug, mailDomain: workspaces.mailDomain })
    .from(workspaces)
    .where(eq(workspaces.id, caller.workspaceId))
    .limit(1);
  const brand = await publicBrand(caller.workspaceId);
  const organizer = (await agentsById(caller.workspaceId, [event.ownerAgentId])).get(
    event.ownerAgentId,
  );
  const actor: Actor = {
    workspaceId: caller.workspaceId,
    workspaceSlug: workspace?.slug ?? caller.workspaceSlug,
    mailDomain: workspace?.mailDomain ?? caller.mailDomain,
    agentId: event.ownerAgentId,
    keyId: "",
    scopes: [MAIL_SELF],
  };
  for (const guest of outside) {
    try {
      const token = guest.rsvpToken ?? newRsvpToken();
      if (!guest.rsvpToken) {
        await db
          .update(calendarGuests)
          .set({ rsvpToken: token })
          .where(eq(calendarGuests.id, guest.id));
      }
      const link = rsvpLink(token);
      const { subject, text } = messageFor(
        event,
        organizer?.displayName ?? "The organizer",
        kind,
        link,
      );
      const ics = icsFor(
        event,
        { name: organizer?.displayName ?? "", address: await organizerAddress(actor) },
        kind,
        guest.email,
        link,
      );
      const sent = await sendMail(actor, {
        to: [guest.email],
        cc: [],
        bcc: [],
        subject,
        text,
        html: invitationHtml(brand, text, link),
        attachments: [
          {
            filename: "invite.ics",
            contentType: `text/calendar; charset=utf-8; method=${kind === "cancel" ? "CANCEL" : "PUBLISH"}`,
            content: base64(ics),
          },
        ],
      });
      result.set(guest.id, sent.rejected.length > 0 ? "failed" : "emailed");
    } catch (error) {
      console.error(
        "calendar invitation not sent",
        event.id,
        error instanceof Error ? error.message : error,
      );
      result.set(guest.id, "failed");
    }
  }
  return result;
}

async function organizerAddress(actor: Actor): Promise<string> {
  return (await senderOf(actor)).address;
}

/** Writes what `mailGuests` reported onto the guests (a cancellation leaves nothing to record: the guest is gone). */
export async function recordDelivery(outcome: Map<string, "emailed" | "failed">): Promise<void> {
  const emailed = [...outcome].filter(([, v]) => v === "emailed").map(([id]) => id);
  const failed = [...outcome].filter(([, v]) => v === "failed").map(([id]) => id);
  if (emailed.length > 0) {
    await db
      .update(calendarGuests)
      .set({ delivery: "emailed" })
      .where(inArray(calendarGuests.id, emailed));
  }
  if (failed.length > 0) {
    await db
      .update(calendarGuests)
      .set({ delivery: "failed" })
      .where(inArray(calendarGuests.id, failed));
  }
}
