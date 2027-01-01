import { expect, it } from "vitest";

import { decodeUri } from "./decode-uri";

it("reads the codes in a part of an address", () => {
  expect(decodeUri("a%20b%24")).toBe("a b$");
  expect(decodeUri("%E0%A4%A")).toBeNull();
});
