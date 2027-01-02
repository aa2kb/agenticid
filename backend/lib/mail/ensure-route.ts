import { MAIL_DOMAIN } from "@/lib/brand";

import { addressOf } from "./address-of";
import { countDomainRules } from "./count-domain-rules";
import { isRuleFor } from "./is-rule-for";
import { routingLimit, MAX_RULES } from "./routing-limit";
import type { Box, Rule } from "./routing-rule";
import { routingUnavailable } from "./routing-unavailable";
import { RULE_ID } from "./rule-id";
import { waitFor } from "./wait-for";

type Provider = {
  list: () => Promise<Rule[]>;
  save: (box: Box, existing: Rule | undefined) => Promise<Rule>;
  /** Called with the domain's new number of rules after one is added. */
  onAdded: (count: number) => void;
};

type Change = { box: Box; found: Rule | undefined; rules: Rule[] };

const ATTEMPTS = 3;
const RETRY_MS = 100;

const isLive = (rule: Rule, box: Box): boolean => rule.enabled && isRuleFor(rule, box);

function requireOwnBox({ id, address }: Box): void {
  if (!address.endsWith(`@${MAIL_DOMAIN}`) || !/^mbx?_[a-zA-Z0-9_-]{1,64}$/.test(id)) {
    throw routingUnavailable();
  }
}

/** Refuses to write over a rule somebody else made for the address, and to add one when the domain is full. */
function requireWritable(found: Rule | undefined, box: Box, rules: Rule[]): void {
  if (found && (!isRuleFor(found, box) || !RULE_ID.test(found.id))) throw routingUnavailable();
  if (!found && countDomainRules(rules) >= MAX_RULES) throw routingLimit.refusal();
}

/** Writes the rule at the provider, then in `rules`. */
async function writeRoute(provider: Provider, change: Change): Promise<void> {
  const { box, found, rules } = change;
  const saved = await provider.save(box, found);
  if (found) {
    Object.assign(found, saved);
    return;
  }
  rules.push(saved);
  provider.onAdded(countDomainRules(rules));
}

/** Makes sure that mail for the mailbox's address reaches this app, and keeps `rules` the same as the provider's. */
export async function ensureRoute(provider: Provider, box: Box, rules: Rule[]): Promise<void> {
  requireOwnBox(box);
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const found = rules.find((rule) => addressOf(rule) === box.address);
    if (found && isLive(found, box)) return;
    requireWritable(found, box, rules);
    try {
      await writeRoute(provider, { box, found, rules });
      return;
    } catch (error) {
      if (routingLimit.isReached(error)) throw error;
      // A timeout can follow a committed write. Re-read before retrying.
      await waitFor(RETRY_MS * attempt);
      rules.splice(0, rules.length, ...(await provider.list()));
      if (rules.some((rule) => isLive(rule, box))) return;
    }
  }
  throw routingUnavailable();
}
