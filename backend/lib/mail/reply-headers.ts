import { bracketed } from "./bracketed";
import { MAX_SUBJECT_CHARS } from "./limits";
import { messageIdsOf } from "./message-ids-of";
import type { MailRow } from "./select-own";

type Answered = Pick<
  MailRow,
  "messageIdHeader" | "providerMessageId" | "referencesHeader" | "subject"
>;

function parentOf({ messageIdHeader, providerMessageId }: Answered): string {
  if (messageIdHeader) return messageIdHeader;
  const [first = ""] = providerMessageId.split(" ");
  return providerMessageId ? bracketed(first) : "";
}

/** The subject and threading headers of a reply, so it stays in the thread of the message it answers. */
export function replyHeaders(original: Answered): {
  subject: string;
  inReplyTo: string;
  references: string;
} {
  const { subject, referencesHeader } = original;
  const parent = parentOf(original);
  const chain = [...messageIdsOf(referencesHeader), ...(parent ? [parent] : [])];
  return {
    subject: /^re:/i.test(subject) ? subject : `Re: ${subject}`.slice(0, MAX_SUBJECT_CHARS),
    inReplyTo: parent,
    references: chain.join(" "),
  };
}
