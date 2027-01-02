import PostalMime from "postal-mime";

import { logFailure } from "../log-failure";
import { htmlToText } from "./html-text";
import type { MailFileContent } from "./mail-file";

const SNIPPET = 200;
const HEADER = 1000;
const ADDRESS = 320;
const NAME = 255;
/** Up to this many recipients of one header are kept. */
const MAX_LISTED = 50;

export type ParsedMail = {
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
  attachments: MailFileContent[];
};
type Mail = Awaited<ReturnType<typeof PostalMime.parse>>;
type Person = {
  address?: string | undefined;
  name?: string | undefined;
  group?: Person[] | undefined;
};

const UNREADABLE: Readonly<ParsedMail> = {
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

const clip = (value: string | null | undefined, max = HEADER): string =>
  (value ?? "").slice(0, max);

const people = (list: Person[] | undefined): string =>
  JSON.stringify(
    (list ?? [])
      .flatMap((person) => person.group ?? [person])
      .filter(({ address }) => address)
      .slice(0, MAX_LISTED)
      .map(({ address, name }) => ({
        address: clip(address?.toLowerCase(), ADDRESS),
        name: clip(name, NAME),
      })),
  );

const filesOf = ({ attachments }: Mail): MailFileContent[] =>
  attachments.map(({ filename, mimeType, content }) => ({
    filename: clip(filename, NAME),
    contentType: clip(mimeType, NAME) || "application/octet-stream",
    content:
      typeof content === "string" ? new TextEncoder().encode(content) : new Uint8Array(content),
  }));

async function snippetOf({ text = "", html = "" }: Mail): Promise<string> {
  const words = text === "" ? await htmlToText(html) : text;
  return clip(words.replaceAll(/\s+/g, " ").trim(), SNIPPET);
}

/** Reads what we index from a raw message. A message that cannot be parsed is still kept, with empty fields. */
export async function parseMail(raw: ArrayBuffer): Promise<ParsedMail> {
  try {
    const mail = await PostalMime.parse(raw);
    // The first one is added by the receiving server (Cloudflare); later ones come from the sender's side.
    const verdict = mail.headers.find(({ key }) => key === "authentication-results");
    return {
      fromAddress: clip(mail.from?.address?.toLowerCase()),
      fromName: clip(mail.from?.name),
      subject: clip(mail.subject),
      snippet: await snippetOf(mail),
      messageIdHeader: clip(mail.messageId),
      inReplyTo: clip(mail.inReplyTo),
      referencesHeader: clip(mail.references),
      toJson: people(mail.to),
      ccJson: people(mail.cc),
      authResults: clip(verdict?.value),
      attachments: filesOf(mail),
    };
  } catch (error) {
    logFailure("A received message could not be read")(error);
    return UNREADABLE;
  }
}
