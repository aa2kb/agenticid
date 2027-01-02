import { MAIL_DOMAIN } from "@/lib/brand";

import { addressOf } from "./address-of";
import type { Rule } from "./routing-rule";

/** How many rules take mail for an address of our domain, ours or not. */
export const countDomainRules = (rules: readonly Rule[]): number =>
  rules.filter((rule) => addressOf(rule)?.endsWith(`@${MAIL_DOMAIN}`)).length;
