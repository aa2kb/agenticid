import { expect, it } from "vitest";

import { checkBareName } from "./check-bare-name";

it("accepts bare names and rejects the reserved double underscore", () => {
  expect(checkBareName("contact_email")).toEqual({ ok: true, name: "contact_email" });
  expect(checkBareName("contact_email__email")).toMatchObject({ ok: false });
  expect(checkBareName("Contact")).toMatchObject({ ok: false });
  expect(checkBareName("_x")).toMatchObject({ ok: false });
  expect(checkBareName("x_")).toMatchObject({ ok: false });
  expect(checkBareName("a".repeat(41))).toMatchObject({ ok: false });
});

it.each([
  [undefined, "name", "Give the name"],
  ["", "table", "Give the table"],
  [
    "a__b",
    "name",
    'The name "a__b" contains "__", which is reserved. Give the bare name and the type separately; the column becomes <name>__<type>',
  ],
  [
    "a__b",
    "table",
    'The table "a__b" contains "__", which is reserved. Give the bare table and the type separately; the column becomes that name',
  ],
  ["a".repeat(41), "name", "The name can have up to 40 characters"],
  [
    "Contact",
    "name",
    'The name "Contact" must use lower case letters, digits and single underscores, and start with a letter',
  ],
])("refuses %j as a %s", (raw, what, message) => {
  expect(checkBareName(raw, what)).toEqual({ ok: false, message });
});
