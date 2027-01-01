import { expect, it } from "vitest";

import { tokenFrom } from "./token-from";

it("takes the password of any user, or a bearer token", () => {
  expect(tokenFrom(`Basic ${btoa("x:se:cret")}`)).toBe("se:cret");
  expect(tokenFrom("bearer secret")).toBe("secret");
});

it("finds nothing in anything else", () => {
  const without = [null, "", "Basic", "Basic ???", `Basic ${btoa("user:")}`, "Digest secret"];
  expect(without.map((header) => tokenFrom(header))).toEqual(without.map(() => null));
});
