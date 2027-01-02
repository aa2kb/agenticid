const encoder = new TextEncoder();

/** The address the seeded workspace receives mail on. */
export const RECIPIENT = "test.sampletenant@mail.agenticid.cloud";

/** An address in the same workspace that does not exist. */
export const UNKNOWN_RECIPIENT = "nobody.sampletenant@mail.agenticid.cloud";

/** A plain text mail. */
export const TEXT_MAIL = encoder.encode(
  [
    "From: Sample <sample@example.com>",
    `To: ${RECIPIENT}`,
    `Message-ID: <local-${process.pid}@example.com>`,
    "Subject: Local test",
    "",
    "Hello.",
    "",
  ].join("\r\n"),
);

/** A mail with only an HTML part, with parts that must not reach the snippet. */
export const HTML_MAIL = encoder.encode(
  [
    "From: sample@example.com",
    `Message-ID: <html-${process.pid}@example.com>`,
    "Subject: Html",
    "Content-Type: text/html",
    "",
    '<style>p{}</style><script>x()</script><p onclick="y()">Code <b>1234</b> &amp; done</p>',
    "",
  ].join("\r\n"),
);
