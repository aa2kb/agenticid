import { expect, it } from "vitest";

import { parseRef } from "./parse-ref";
import { refString } from "./ref-string";

it("round-trips every shape", () => {
  for (const text of [
    "agent/ag_1",
    "team/tm_1",
    "database/db_1",
    "table/db_1/orders",
    "row/db_1/orders/rw_9",
    "drive/dr_1",
    "folder/nd_1",
    "file/nd_2",
    "list/tl_1",
    "task/tk_1",
    "calendar/ag_1",
    "event/ev_1",
    "inbox/ag_1",
    "thread/msg_1",
    "message/msg_1",
  ]) {
    const ref = parseRef(text);
    expect(ref, text).not.toBeNull();
    expect(refString(ref!)).toBe(text);
  }
});

it("reads a full permanent link, with or without a query or a trailing slash", () => {
  expect(
    parseRef("https://app.agenticid.cloud/app/items/row/db_1/orders/rw_9?agent=iris#c"),
  ).toEqual({ kind: "row", ids: ["db_1", "orders", "rw_9"] });
  expect(parseRef("http://mac-mini.ts.net:5197/items/file/nd_2/")).toEqual({
    kind: "file",
    ids: ["nd_2"],
  });
});

it("refuses what is not a ref", () => {
  for (const text of [
    "",
    "row/db_1",
    "row/db_1/orders/rw_9/extra",
    "nope/x",
    "agent/",
    "agent/a b",
    "agent/../x",
    "file/%E0%A4%A",
    "table/db_1/",
  ]) {
    expect(parseRef(text), text).toBeNull();
  }
});
