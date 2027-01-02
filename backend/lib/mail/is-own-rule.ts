import { MAIL_DOMAIN } from "@/lib/brand";

import { addressOf } from "./address-of";
import type { Rule } from "./routing-rule";
import { ruleOwner } from "./rule-owner";

/** True for a rule we made: named for a mailbox, for one address of our domain, and delivering to this app alone. */
export function isOwnRule(rule: Rule): boolean {
  const { actions } = rule;
  const [action] = actions;
  return (
    ruleOwner(rule) !== undefined &&
    addressOf(rule)?.endsWith(`@${MAIL_DOMAIN}`) === true &&
    actions.length === 1 &&
    action?.type === "worker" &&
    action.value?.length === 1 &&
    action.value[0] === "agenticid"
  );
}
