import { vi } from "vitest";
import type { Mock } from "vitest";

import handler from "../../../../email/_default";

/** The mailbox of the sampletenant workspace. */
export const TEST_MAILBOX = "test.sampletenant@mail.agenticid.cloud";

/** A short plain text mail. */
export const PLAIN_MAIL = [
  "From: Ada <Ada@example.com>",
  "To: test.sampletenant@mail.agenticid.cloud",
  "Subject: Hello",
  "Message-ID: <m1@example.com>",
  "",
  "First line.",
  "",
].join("\r\n");

/** A mail with HTML text and one attached text file. */
export const MAIL_WITH_FILE = [
  "From: ada@example.com",
  "Subject: Files",
  'Content-Type: multipart/mixed; boundary="b"',
  "",
  "--b",
  "Content-Type: text/html",
  "",
  "<style>p{}</style><p>See <b>file</b></p>",
  "--b",
  "Content-Type: text/plain",
  'Content-Disposition: attachment; filename="../../notes.txt"',
  "",
  "notes",
  "--b--",
  "",
].join("\r\n");

/** Delivers a mail as Cloudflare does; returns the function that records a refusal. */
export async function deliverMail(to: string, source = PLAIN_MAIL): Promise<Mock> {
  const setReject = vi.fn();
  const message = { from: "Bounce@example.com", to, raw: new Response(source).body!, setReject };
  await handler(message as never, {}, {} as never);
  return setReject;
}
