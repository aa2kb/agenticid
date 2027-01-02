import { expect, it } from "vitest";

import { sampleInbox } from "./sample-inbox";

const found = (agent?: string, search?: string): string[] =>
  sampleInbox(agent, undefined, search).messages.map((message) => message.id);

it("lists every message without a filter, and for an agent that is not in the sample", () => {
  const all = ["msg_invoice", "msg_login", "msg_report", "msg_receipt"];
  expect(found()).toEqual(all);
  expect(found("sales")).toEqual(all);
  expect(sampleInbox("sales").agentFilter).toBeNull();
});

it("filters by agent and by subject or sender, in any case", () => {
  expect(found("billing")).toEqual(["msg_invoice", "msg_receipt"]);
  expect(found("billing", " FABRIKAM ")).toEqual(["msg_receipt"]);
  expect(found("support", "invoice")).toEqual([]);
});

it("opens the chosen message, or none", () => {
  expect(sampleInbox(undefined, "msg_login").selected?.fromName).toBe("Priya Raman");
  expect(sampleInbox(undefined, "msg_gone").selected).toBeNull();
});
