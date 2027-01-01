import type { EventRow } from "../calendar/event-row";
import type { InviteKind } from "./invite-kind";
import { whenText } from "./when-text";

type Message = { subject: string; text: string };
type Invitation = { kind: InviteKind; link: string; organizer: string };

const SUBJECTS: Readonly<Record<InviteKind, string>> = {
  invite: "Invitation",
  update: "Updated invitation",
  cancel: "Canceled",
};

function lead({ title }: EventRow, { kind, organizer }: Invitation): string {
  if (kind === "cancel") return `${organizer} canceled "${title}".`;
  return kind === "invite"
    ? `${organizer} invited you to "${title}".`
    : `${organizer} changed "${title}". Please answer again.`;
}

const ending = ({ kind, link }: Invitation): string[] =>
  kind === "cancel"
    ? ["The event no longer appears in the invitation link."]
    : [
        `Accept, tentatively accept or decline here: ${link}`,
        "",
        "The link is yours alone and opens only this event. The attached .ics file adds it to your calendar app.",
      ];

/** The subject and plain-text body of one guest's message. */
export function messageFor(event: EventRow, invitation: Invitation): Message {
  const lines = [
    lead(event, invitation),
    "",
    `When: ${whenText(event)}`,
    ...(event.location ? [`Where: ${event.location}`] : []),
    ...(event.notes ? ["", event.notes] : []),
    "",
    ...ending(invitation),
  ];
  return { subject: `${SUBJECTS[invitation.kind]}: ${event.title}`, text: lines.join("\n") };
}
