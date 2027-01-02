import { expect, it, vi } from "vitest";
import type { Mock } from "vitest";

import { MAIL_DOMAIN } from "@/lib/brand";

import { client } from "./routing";
import type { Routes } from "./routing";
import type { Rule } from "./routing-rule";

vi.mock("./wait-for", () => ({ waitFor: async () => {} }));
vi.mock("../log-failure", () => ({ logFailure: () => () => null }));

const box = { id: "mb_1", address: `ada.one@${MAIL_DOMAIN}` };
const rule: Rule = {
  id: "a".repeat(32),
  name: "AgenticID mailbox mb_1 1700000000000",
  enabled: true,
  matchers: [{ type: "literal", field: "to", value: box.address }],
  actions: [{ type: "worker", value: ["agenticid"] }],
};
const unavailable = { status: 503, code: "mail_routing_unavailable" };
const page = (result: unknown, info?: object): Response =>
  Response.json({ success: true, result, ...(info ? { result_info: info } : {}) });
const refused = (message: string): Response =>
  Response.json({ success: false, errors: [{ message }] }, { status: 400 });

type Connection = {
  send: Mock<(url: string, init: RequestInit) => Promise<Response>>;
  api: Routes;
};

function connect(...replies: (() => Response)[]): Connection {
  const send = vi.fn(async (_url: string, _init: RequestInit) => {
    const reply = replies.length > 1 ? replies.shift() : replies[0];
    return reply!();
  });
  return { send, api: client("1".repeat(32), "fixture", send as unknown as typeof fetch) };
}

it("reads every page", async () => {
  const full = Array.from({ length: 100 }, () => rule);
  const { send, api } = connect(
    () => page(full, { total_count: 101 }),
    () => page([rule], { total_count: 101 }),
  );
  expect(await api.list()).toHaveLength(101);
  expect(send).toHaveBeenCalledTimes(2);
});

it("reads rules of other shapes, with the parts it needs filled in", async () => {
  const { api } = connect(() =>
    page([{ matchers: [{ type: "all" }], actions: [{ type: "drop" }] }]),
  );
  expect(await api.list()).toMatchObject([{ id: "", name: "", enabled: false }]);
});

it.each([
  ["no list", () => page({})],
  ["fewer rules than it counts", () => page([rule], { total_pages: 1, total_count: 2 })],
  ["a page that is not JSON", () => new Response("<html>")],
  ["a failure", () => Response.json({ success: false }, { status: 500 })],
])("refuses an answer with %s, after reading once more", async (_, reply) => {
  const { send, api } = connect(reply);
  await expect(api.list()).rejects.toMatchObject(unavailable);
  expect(send).toHaveBeenCalledTimes(2);
});

it("tells a full domain from any other refusal", async () => {
  const full = connect(() => refused("Maximum number of rules reached"));
  await expect(full.api.ensure(box, [])).rejects.toMatchObject({
    status: 409,
    code: "mail_routing_limit",
  });
  expect(full.send).toHaveBeenCalledTimes(1);
  await expect(connect(() => refused("No")).api.ensure(box, [])).rejects.toMatchObject(unavailable);
});

it("warns once the domain reaches 150 rules", async () => {
  const others = Array.from({ length: 149 }, () => ({ ...rule, name: "Support" }));
  const { api } = connect(() => page(rule));
  const elsewhere = others.map((other, i) => ({
    ...other,
    matchers: [{ type: "literal", field: "to", value: `p${i}@${MAIL_DOMAIN}` }],
  }));
  const log = vi.spyOn(console, "warn").mockImplementation(() => {});
  await api.ensure(box, elsewhere);
  expect(log).toHaveBeenCalledWith('{"msg":"Mail routing capacity","count":150,"limit":200}');
  log.mockRestore();
});

it.each([
  ["somebody else's rule", { name: "Support" }],
  ["a rule with an id that is not the provider's", { id: "../../zones" }],
])("never removes %s", async (_, change) => {
  const { send, api } = connect(() => page({}));
  await expect(api.remove({ ...rule, ...change })).rejects.toMatchObject(unavailable);
  expect(send).not.toHaveBeenCalled();
  await api.remove(rule);
  expect(send.mock.calls[0]?.[0]).toMatch(new RegExp(`/rules/${rule.id}$`));
});
