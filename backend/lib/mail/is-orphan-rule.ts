import { MAIL_DOMAIN } from "@/lib/brand";

import { isOwnRule } from "./is-own-rule";
import { isRuleFor } from "./is-rule-for";
import { needsRoute } from "./needs-route";
import type { Rule } from "./routing-rule";
import { ruleOwner } from "./rule-owner";
import type { MailboxRow } from "./select-mailboxes";

/** A create or rename reserves its route before its transaction, so a new rule can be ahead of its mailbox. */
const FRESH_MS = 120_000;

/** True for a rule we made that no mailbox needs any more. Never true for a new one, or one whose mailbox left our domain. */
export function isOrphanRule(rule: Rule, boxes: readonly MailboxRow[]): boolean {
  const owner = ruleOwner(rule);
  if (!owner || !isOwnRule(rule)) return false;
  const isNeeded = boxes.some((box) => needsRoute(box) && isRuleFor(rule, box));
  const hasMoved = boxes.some(
    ({ id, address }) => id === owner.mailboxId && !address.endsWith(`@${MAIL_DOMAIN}`),
  );
  return !isNeeded && !hasMoved && owner.writtenAt <= Date.now() - FRESH_MS;
}
