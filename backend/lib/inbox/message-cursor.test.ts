import { expect, it } from "vitest";

import { messageCursor } from "./message-cursor";

it("reads back the place it wrote", () => {
  const place = { at: 1_700_000_000_123, id: "msg_abc123" };
  expect(messageCursor.read(messageCursor.write(place))).toEqual(place);
});

it.each([
  undefined,
  "",
  "msg_abc",
  "12.",
  ".msg_abc",
  "12.msg abc",
  "-1.msg_abc",
  "12.msg_abc' or 1=1",
])("reads %s as no cursor", (cursor) => {
  expect(messageCursor.read(cursor)).toBeUndefined();
});

it("refuses a time or an id that is too long", () => {
  expect(messageCursor.read(`${"1".repeat(16)}.msg`)).toBeUndefined();
  expect(messageCursor.read(`1.${"a".repeat(65)}`)).toBeUndefined();
});
