import { expect, it } from "vitest";

import { slugError } from "./slug-error";
import { slugFromName } from "./slug-from-name";

it("accepts an address made from a name", () => {
  expect(slugFromName(" Acme Labs! ")).toBe("acme-labs");
  expect(slugFromName(`${"a".repeat(31)} b`)).toBe("a".repeat(31));
  expect(slugError(" Acme-Labs ")).toBeNull();
});

it.each(["ab", "a".repeat(33), "-acme", "acme-", "ac me"])("refuses the form of %j", (slug) => {
  expect(slugError(slug)).toBe("Address: 3 to 32 letters, numbers or hyphens");
});

it.each(["admin", "admin-2", "a-d-m-i-n", "xn--abc", "v1-2", "g00gle-labs", "paypa1"])(
  "refuses the reserved address %s",
  (slug) => {
    expect(slugError(slug)).toBe("That address is reserved");
  },
);
