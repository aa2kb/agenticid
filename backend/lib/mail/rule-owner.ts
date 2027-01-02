import type { Rule } from "./routing-rule";

/** The mailbox a rule's name says it was made for, and when it was written in ms (0 when the name has no time). */
export function ruleOwner({ name }: Rule): { mailboxId: string; writtenAt: number } | undefined {
  const [, mailboxId, writtenAt] =
    /^AgenticID mailbox (mbx?_[a-zA-Z0-9_-]{1,64})(?: ([0-9]{13}))?$/.exec(name) ?? [];
  return mailboxId === undefined ? undefined : { mailboxId, writtenAt: Number(writtenAt ?? 0) };
}
