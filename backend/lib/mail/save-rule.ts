import { isRuleFor } from "./is-rule-for";
import type { RoutingRequest } from "./routing-request";
import { routingRule } from "./routing-rule";
import type { Box, Rule } from "./routing-rule";
import { routingUnavailable } from "./routing-unavailable";

/** Writes the rule of a mailbox, over the one it had when there is one. Refuses an answer that is not that rule. */
export async function saveRule(
  request: RoutingRequest,
  box: Box,
  existing: Rule | undefined,
): Promise<Rule> {
  const { result } = await request(existing ? `/${existing.id}` : "", {
    method: existing ? "PUT" : "POST",
    body: {
      name: `AgenticID mailbox ${box.id} ${Date.now()}`,
      enabled: true,
      matchers: [{ type: "literal", field: "to", value: box.address }],
      actions: [{ type: "worker", value: ["agenticid"] }],
    },
  });
  const saved = routingRule.safeParse(result);
  if (!saved.success || !saved.data.enabled || !isRuleFor(saved.data, box)) {
    throw routingUnavailable();
  }
  return saved.data;
}
