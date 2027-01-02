import { addressOf } from "./address-of";
import { isOwnRule } from "./is-own-rule";
import type { Box, Rule } from "./routing-rule";
import { ruleOwner } from "./rule-owner";

/** True for the rule we made for this mailbox and this address. */
export const isRuleFor = (rule: Rule, box: Box): boolean =>
  isOwnRule(rule) && ruleOwner(rule)?.mailboxId === box.id && addressOf(rule) === box.address;
