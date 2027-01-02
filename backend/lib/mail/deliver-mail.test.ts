import { expect, it, vi } from "vitest";
import { sendEmail } from "void/email";
import type { SendEmailResult } from "void/email";

import { deliverMail } from "./deliver-mail";

vi.mock("void/email", () => ({ sendEmail: vi.fn() }));

const sender = {
  address: "ada@example.com",
  name: "",
  mailboxId: "mb_1",
  status: "active" as const,
};
const out = {
  to: ["a@example.com"],
  cc: [],
  bcc: [],
  subject: "Hi",
  text: "Text",
  attachments: [],
};
const answer = (result: unknown): void => {
  vi.mocked(sendEmail).mockResolvedValueOnce(result as SendEmailResult);
};
const delivery = (recipient: string, rest: object): object => ({ recipient, ...rest });

it("sends only the parts the message has", async () => {
  answer({ ok: true, ids: [{ recipient: "a@example.com", messageId: "m1" }] });
  await deliverMail(sender, out, []);
  expect(sendEmail).toHaveBeenLastCalledWith({
    from: { email: "ada@example.com" },
    to: ["a@example.com"],
    subject: "Hi",
    text: "Text",
    attachments: [],
  });
});

it("names each id once", async () => {
  answer({
    ok: true,
    ids: [
      { recipient: "a@example.com", messageId: "m1" },
      { recipient: "b@example.com", messageId: "m1" },
    ],
  });
  expect(await deliverMail(sender, out, [])).toEqual({ messageIds: ["m1"], rejected: [] });
});

it("names the recipients that were refused when others were accepted", async () => {
  answer({
    ok: false,
    deliveries: [
      delivery("a@example.com", { ok: true, messageId: "m1" }),
      delivery("b@example.com", { ok: false, error: { code: "INVALID_TO" } }),
    ],
  });
  expect(await deliverMail(sender, out, [])).toEqual({
    messageIds: ["m1"],
    rejected: [{ address: "b@example.com", code: "INVALID_TO" }],
  });
});

it("refuses when nobody was accepted, with the first reason", async () => {
  answer({
    ok: false,
    deliveries: [delivery("a@example.com", { ok: false, error: { code: "INVALID_TO" } })],
  });
  await expect(deliverMail(sender, out, [])).rejects.toMatchObject({ code: "recipient_rejected" });
});

it("refuses when the service fails as a whole", async () => {
  answer({ ok: false, error: { code: "QUOTA_EXCEEDED" } });
  await expect(deliverMail(sender, out, [])).rejects.toMatchObject({ status: 429 });
});
