import type { Outbox } from "../../../support/mail-test";

/** Read a guest token from the message addressed to that guest. */
export function linkOf(outbox: Outbox, index: number): string {
  const text = outbox.messages[index]?.text;
  const token = /https:\/\/app\.agenticid\.cloud\/rsvp\/([A-Za-z0-9_-]+)/.exec(text ?? "")?.[1];
  if (!token) throw new Error("Missing invitation link in test delivery");
  return token;
}
