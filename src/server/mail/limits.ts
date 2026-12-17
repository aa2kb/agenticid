/** Limits of incoming mail (docs/inbound-mail.md). Real quotas and rate limits come in M4. */

/** Messages one mailbox takes in a rolling 24 hours. */
export const MAX_MESSAGES_PER_MAILBOX_PER_DAY = 200;

/** The SMTP answer for a mailbox at that limit. */
export const MAILBOX_FULL_REASON = "552 5.2.2 Mailbox full";

/** Messages one agent may send in a rolling 24 hours . */
export const MAX_SENT_PER_AGENT_PER_DAY = 100;

/** Limits of one outgoing message. */
export const MAX_RECIPIENTS = 20;
export const MAX_SUBJECT_CHARS = 255;
export const MAX_TEXT_CHARS = 200_000;
export const MAX_HTML_CHARS = 500_000;
export const MAX_ATTACHMENT_FILES = 10;
/** All files of one message together, decoded. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
