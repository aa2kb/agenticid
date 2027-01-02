import { expect, it } from "vitest";

import { DEFERRED_PREFIX } from "./deferred-prefix";
import { readDeferredMail } from "./read-deferred-mail";

const header = {
  id: "msg_1",
  at: 5,
  recipient: { workspaceId: "ws_1", agentId: "ag_1", mailboxId: "mb_1" },
  envelope: { from: "a@example.com", to: "b@example.com" },
};
const key = `${DEFERRED_PREFIX}msg_1`;
const stored = (line: string): Uint8Array => new TextEncoder().encode(line);

it("gives back the envelope and the original bytes, line feeds included", () => {
  const { raw, ...rest } = readDeferredMail(
    key,
    stored(`${JSON.stringify(header)}\nSubject: a\n\nb\n`),
  );
  expect(rest).toEqual(header);
  expect(new TextDecoder().decode(raw)).toBe("Subject: a\n\nb\n");
});

it.each(["", "\nbody", JSON.stringify(header), '{"id":"msg_1"}\nbody'])(
  "refuses %j, which has no complete envelope",
  (line) => {
    expect(() => readDeferredMail(key, stored(line))).toThrow("Invalid archived envelope");
  },
);

it("refuses a delivery stored under another message's name", () => {
  expect(() =>
    readDeferredMail(`${DEFERRED_PREFIX}msg_2`, stored(`${JSON.stringify(header)}\nbody`)),
  ).toThrow("Delivery ID mismatch");
});
