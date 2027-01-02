import { expect, it, vi } from "vitest";
import type { Mock } from "vitest";

import { MAIL_DOMAIN } from "@/lib/brand";

import { ensureRoute } from "./ensure-route";
import { routingLimit } from "./routing-limit";
import type { Rule } from "./routing-rule";
import { routingUnavailable } from "./routing-unavailable";

vi.mock("./wait-for", () => ({ waitFor: async () => {} }));

const box = { id: "mb_1", address: `ada.one@${MAIL_DOMAIN}` };
const ruleFor = (address: string, change: Partial<Rule> = {}): Rule => ({
  id: "a".repeat(32),
  name: "AgenticID mailbox mb_1 1700000000000",
  enabled: true,
  matchers: [{ type: "literal", field: "to", value: address }],
  actions: [{ type: "worker", value: ["agenticid"] }],
  ...change,
});
const live = ruleFor(box.address);
const unavailable = { status: 503, code: "mail_routing_unavailable" };

type FakeProvider = {
  list: Mock<() => Promise<Rule[]>>;
  save: Mock<() => Promise<Rule>>;
  onAdded: Mock<(count: number) => void>;
};

function provider(listed: Rule[] = []): FakeProvider {
  return { list: vi.fn(async () => listed), save: vi.fn(async () => live), onAdded: vi.fn() };
}

it("writes nothing when the route is live", async () => {
  const api = provider();
  await ensureRoute(api, box, [live]);
  expect(api.save).not.toHaveBeenCalled();
});

it("adds the route to the list it was given, and tells the new number of rules", async () => {
  const api = provider();
  const rules = [ruleFor(`bob.one@${MAIL_DOMAIN}`, { name: "Support" })];
  await ensureRoute(api, box, rules);
  expect(rules.at(-1)).toEqual(live);
  expect(api.onAdded).toHaveBeenCalledWith(2);
});

it("writes over its own rule that is switched off", async () => {
  const api = provider();
  const off = ruleFor(box.address, { enabled: false });
  await ensureRoute(api, box, [off]);
  expect(api.save).toHaveBeenCalledWith(box, off);
  expect(off.enabled).toBe(true);
  expect(api.onAdded).not.toHaveBeenCalled();
});

it.each([
  ["an address of another domain", { id: "mb_1", address: "ada@example.com" }],
  ["an id that is no mailbox", { id: "mb_1/../x", address: box.address }],
])("refuses %s", async (_, wrong) => {
  const api = provider();
  await expect(ensureRoute(api, wrong, [])).rejects.toMatchObject(unavailable);
  expect(api.save).not.toHaveBeenCalled();
});

it.each([
  ["somebody else's rule", { name: "Support" }],
  ["an id that is not the provider's", { id: "../zones", enabled: false }],
])("refuses to write over %s, even with a rule of its own after it", async (_, change) => {
  const api = provider();
  const rules = [ruleFor(box.address, change), live];
  await expect(ensureRoute(api, box, rules)).rejects.toMatchObject(unavailable);
  expect(api.save).not.toHaveBeenCalled();
});

it("does not try again when the provider says the domain is full", async () => {
  const api = provider();
  api.save.mockRejectedValue(routingLimit.refusal());
  await expect(ensureRoute(api, box, [])).rejects.toMatchObject({ status: 409 });
  expect(api.save).toHaveBeenCalledTimes(1);
});

it("finds a write that was saved although it failed", async () => {
  const api = provider([live]);
  api.save.mockRejectedValue(routingUnavailable());
  const rules: Rule[] = [];
  await ensureRoute(api, box, rules);
  expect(api.save).toHaveBeenCalledTimes(1);
  expect(rules).toEqual([live]);
});

it("gives up after three tries", async () => {
  const api = provider();
  api.save.mockRejectedValue(routingUnavailable());
  await expect(ensureRoute(api, box, [])).rejects.toMatchObject(unavailable);
  expect(api.save).toHaveBeenCalledTimes(3);
});
