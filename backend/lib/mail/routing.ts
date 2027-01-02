import { logger } from "void/log";

import { countDomainRules } from "./count-domain-rules";
import { ensureRoute } from "./ensure-route";
import { isOwnRule } from "./is-own-rule";
import { listRules } from "./list-rules";
import { MAX_RULES } from "./routing-limit";
import { routingRequest } from "./routing-request";
import type { Box, Rule } from "./routing-rule";
import { routingUnavailable } from "./routing-unavailable";
import { RULE_ID } from "./rule-id";
import { saveRule } from "./save-rule";

/** The mail routes of one domain. `ensure` keeps the list it is given the same as the provider's. */
export type Routes = {
  list: () => Promise<Rule[]>;
  ensure: (box: Box, rules: Rule[]) => Promise<void>;
  remove: (rule: Rule) => Promise<void>;
};

/** From this many rules of the domain on, the log warns that it is filling up. */
const WARN_FROM = 150;

const warnCapacity = (count: number): void => {
  logger.warn("Mail routing capacity", { count, limit: MAX_RULES });
};

const warnWhenReached = (count: number): void => {
  if (count === WARN_FROM) warnCapacity(count);
};

/** Literal inbound routes at the mail provider. A valid route never replaces the recipient check in the database. */
export function client(zone: string, token: string, send: typeof fetch = fetch): Routes {
  const request = routingRequest(zone, token, send);
  const listRoutes = async (): Promise<Rule[]> => {
    const rules = await listRules(request);
    const count = countDomainRules(rules);
    if (count >= WARN_FROM) warnCapacity(count);
    return rules;
  };
  const saveRoute = async (box: Box, existing: Rule | undefined): Promise<Rule> =>
    saveRule(request, box, existing);
  const provider = { list: listRoutes, save: saveRoute, onAdded: warnWhenReached };
  return {
    list: listRoutes,
    ensure: async (box, rules) => ensureRoute(provider, box, rules),
    remove: async (rule) => {
      if (!isOwnRule(rule) || !RULE_ID.test(rule.id)) throw routingUnavailable();
      await request(`/${rule.id}`, { method: "DELETE" });
    },
  };
}
