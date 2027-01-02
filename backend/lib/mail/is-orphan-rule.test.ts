import { expect, it } from "vitest";

import { MAIL_DOMAIN } from "@/lib/brand";

import { isOrphanRule } from "./is-orphan-rule";
import type { Rule } from "./routing-rule";

const address = `ada.one@${MAIL_DOMAIN}`;
const box = { id: "mb_1", address, status: "active" as const };
const ruleNamed = (name: string): Rule => ({
  id: "1".repeat(32),
  name,
  enabled: true,
  matchers: [{ type: "literal", field: "to", value: address }],
  actions: [{ type: "worker", value: ["agenticid"] }],
});
const old = ruleNamed("AgenticID mailbox mb_1 1700000000000");

it("is a rule we made that no mailbox needs", () => {
  expect(isOrphanRule(old, [])).toBe(true);
  expect(isOrphanRule(old, [{ ...box, status: "disabled" }])).toBe(true);
  expect(isOrphanRule(old, [{ ...box, address: `new.one@${MAIL_DOMAIN}` }])).toBe(true);
});

it("is never a rule in use, a new one, or one somebody else made", () => {
  expect(isOrphanRule(old, [box])).toBe(false);
  expect(isOrphanRule(ruleNamed(`AgenticID mailbox mb_1 ${Date.now()}`), [])).toBe(false);
  expect(isOrphanRule(ruleNamed("Support"), [])).toBe(false);
});

it("is never the rule of a mailbox that is on another domain", () => {
  expect(isOrphanRule(old, [{ ...box, address: "ada@example.com" }])).toBe(false);
});
