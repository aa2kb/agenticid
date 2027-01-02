import type { SendInput } from "../api/mail-schemas";

/** What the service needs to send one message; `reply` is set for a reply. */
export type Outgoing = {
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  text: string;
  html?: string | undefined;
  attachments: SendInput["attachments"];
  reply?: { inReplyTo: string; references: string; threadId: string };
};
