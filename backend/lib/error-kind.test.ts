import { expect, it } from "vitest";

import { errorKind } from "./error-kind";

it("names a failure without repeating its message", () => {
  const refused = Object.assign(new Error("ann@example.com exists"), { code: "23505" });
  expect(errorKind(refused)).toBe("Error 23505");
  expect(errorKind(new Error("Failed query: ann@example.com", { cause: refused }))).toBe(
    "Error 23505",
  );
  expect(errorKind(new TypeError("fetch failed"))).toBe("TypeError");
  expect(errorKind("ann@example.com")).toBe("string");
});
