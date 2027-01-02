import { expect, it } from "vitest";

import { MAIL_DOMAIN } from "@/lib/brand";

import { isOwnRule } from "./is-own-rule";
import { isRuleFor } from "./is-rule-for";
import type { Rule } from "./routing-rule";

const address = `ada.one@${MAIL_DOMAIN}`;
const rule: Rule = {
  id: "1".repeat(32),
  name: "AgenticID mailbox mb_1 1700000000000",
  enabled: true,
  matchers: [{ type: "literal", field: "to", value: address }],
  actions: [{ type: "worker", value: ["agenticid"] }],
};
const [matcher] = rule.matchers;
const [action] = rule.actions;

it("knows a rule we made, with or without a time in its name", () => {
  expect(isOwnRule(rule)).toBe(true);
  expect(isOwnRule({ ...rule, name: "AgenticID mailbox mb_1" })).toBe(true);
});

it.each<[string, Partial<Rule>]>([
  ["has a name of somebody else", { name: "Support" }],
  ["has more behind its name", { name: "AgenticID mailbox mb_1 1700000000000 x" }],
  ["is a catch-all", { matchers: [{ type: "all" }] }],
  ["takes a second address", { matchers: [matcher!, matcher!] }],
  ["matches the sender", { matchers: [{ type: "literal", field: "from", value: address }] }],
  ["is for another domain", { matchers: [{ ...matcher!, value: "ada@example.com" }] }],
  ["forwards", { actions: [{ type: "forward", value: ["a@example.com"] }] }],
  ["does a second thing", { actions: [action!, { type: "drop" }] }],
  ["goes to another app", { actions: [{ type: "worker", value: ["other"] }] }],
])("never counts a rule that %s as ours", (_, change) => {
  expect(isOwnRule({ ...rule, ...change })).toBe(false);
});

it("matches a mailbox by its id and its address together", () => {
  expect(isRuleFor(rule, { id: "mb_1", address })).toBe(true);
  expect(isRuleFor(rule, { id: "mb_2", address })).toBe(false);
  expect(isRuleFor(rule, { id: "mb_1", address: `bob.one@${MAIL_DOMAIN}` })).toBe(false);
});
