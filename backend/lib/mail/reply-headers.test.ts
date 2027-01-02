import { expect, it } from "vitest";

import { replyHeaders } from "./reply-headers";

const original = {
  subject: "Plan",
  messageIdHeader: "<two@example.com>",
  providerMessageId: "",
  referencesHeader: "<one@example.com> broken",
};

it("names the message it answers after the ones before it, and drops what is no message id", () => {
  expect(replyHeaders(original)).toEqual({
    subject: "Re: Plan",
    inReplyTo: "<two@example.com>",
    references: "<one@example.com> <two@example.com>",
  });
});

it("uses the service's first id for a message without a header", () => {
  const sent = { ...original, messageIdHeader: "", providerMessageId: "a@host b@host" };
  expect(replyHeaders(sent).inReplyTo).toBe("<a@host>");
  const neither = { ...sent, providerMessageId: "", referencesHeader: "" };
  expect(replyHeaders(neither)).toMatchObject({ inReplyTo: "", references: "" });
});

it("adds Re: once, and keeps the subject within its limit", () => {
  expect(replyHeaders({ ...original, subject: "RE: Plan" }).subject).toBe("RE: Plan");
  expect(replyHeaders({ ...original, subject: "a".repeat(255) }).subject).toHaveLength(255);
});
