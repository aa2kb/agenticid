/** Reads what we index from a raw message. A message that cannot be parsed is still kept, with empty fields. */
import PostalMime from "postal-mime";

import { logFailure } from "../log-failure";
import { htmlToText } from "./html-text";

const SNIPPET = 200;
const HEADER = 1000;

export interface ParsedMail {
  fromAddress: string;
  fromName: string;
  subject: string;
  snippet: string;
  messageIdHeader: string;
  inReplyTo: string;
  referencesHeader: string;
  toJson: string;
  ccJson: string;
  authResults: string;
  attachments: { filename: string; contentType: string; content: Uint8Array }[];
}

const clip = (value: string | undefined, max = HEADER): string => (value ?? "").slice(0, max);
const bytes = (content: ArrayBuffer | Uint8Array | string): Uint8Array =>
  typeof content === "string" ? new TextEncoder().encode(content) : new Uint8Array(content);

/** Up to this many recipients of one header are kept. */
const MAX_LISTED = 50;

type Person = {
  address?: string | undefined;
  name?: string | undefined;
  group?: Person[] | undefined;
};
const people = (list: Person[] | undefined): string =>
  JSON.stringify(
    (list ?? [])
      .flatMap((p) => (p.group ? p.group : [p]))
      .filter((p) => p.address)
      .slice(0, MAX_LISTED)
      .map((p) => ({ address: clip(p.address?.toLowerCase(), 320), name: clip(p.name, 255) })),
  );

export async function parseMail(raw: ArrayBuffer): Promise<ParsedMail> {
  const empty: ParsedMail = {
    fromAddress: "",
    fromName: "",
    subject: "",
    snippet: "",
    messageIdHeader: "",
    inReplyTo: "",
    referencesHeader: "",
    toJson: "[]",
    ccJson: "[]",
    authResults: "",
    attachments: [],
  };
  try {
    const mail = await PostalMime.parse(raw);
    const text = mail.text || (await htmlToText(mail.html ?? ""));
    return {
      fromAddress: clip(mail.from?.address?.toLowerCase()),
      fromName: clip(mail.from?.name),
      subject: clip(mail.subject),
      snippet: clip(text.replaceAll(/\s+/g, " ").trim(), SNIPPET),
      messageIdHeader: clip(mail.messageId),
      inReplyTo: clip(mail.inReplyTo),
      referencesHeader: clip(mail.references),
      toJson: people(mail.to),
      ccJson: people(mail.cc),
      // The first one is added by the receiving server (Cloudflare); later ones come from the sender's side.
      authResults: clip(mail.headers.find((h) => h.key === "authentication-results")?.value),
      attachments: mail.attachments.map((a) => ({
        filename: clip(a.filename ?? "", 255),
        contentType: clip(a.mimeType, 255) || "application/octet-stream",
        content: bytes(a.content),
      })),
    };
  } catch (error) {
    logFailure("A received message could not be read")(error);
    return empty;
  }
}
