import { expect, it } from "vitest";

import { MAX_RECIPIENTS } from "./limits";
import { replyRecipients } from "./reply-recipients";
import type { MailRow } from "./select-own";

const people = (...addresses: string[]): string =>
  JSON.stringify(addresses.map((address) => ({ address, name: "" })));
const mail = (fields: Partial<MailRow>): MailRow =>
  ({
    direction: "in",
    fromAddress: "ada@example.com",
    toJson: people("Me@example.com", "bob@example.com"),
    ccJson: people("ADA@example.com", "cy@example.com"),
    ...fields,
  }) as MailRow;
const sender = "me@example.com";

it("answers received mail to its sender alone", () => {
  expect(replyRecipients(mail({}), { replyAll: false, sender })).toEqual({
    to: ["ada@example.com"],
    cc: [],
  });
});

it("answers everyone once with replyAll, never the agent itself", () => {
  expect(replyRecipients(mail({}), { replyAll: true, sender })).toEqual({
    to: ["ada@example.com"],
    cc: ["bob@example.com", "cy@example.com"],
  });
});

it.each([true, false])(
  "answers sent mail to the people it was sent to (replyAll %s)",
  (replyAll) => {
    const sent = mail({ direction: "out", fromAddress: sender });
    expect(replyRecipients(sent, { replyAll, sender })).toEqual({
      to: ["bob@example.com"],
      cc: ["ada@example.com", "cy@example.com"],
    });
  },
);

it("refuses when only the agent itself is left", () => {
  const own = mail({ fromAddress: "ME@example.com" });
  expect(() => replyRecipients(own, { replyAll: false, sender })).toThrow(
    expect.objectContaining({
      status: 400,
      message: "There is nobody to answer on this message",
    }),
  );
});

it("refuses more people than one message may have", () => {
  const many = Array.from({ length: MAX_RECIPIENTS }, (_, i) => `p${i}@example.com`);
  const crowd = mail({ toJson: people(...many), ccJson: "[]" });
  expect(() => replyRecipients(crowd, { replyAll: true, sender })).toThrow(
    expect.objectContaining({ status: 400, message: "At most 20 recipients in all" }),
  );
});

it("refuses a stored list it cannot read, rather than leaving people out", () => {
  for (const toJson of ["{", '[{"name":"Bob"}]']) {
    expect(() => replyRecipients(mail({ toJson }), { replyAll: true, sender })).toThrow();
  }
});
