import { expect, it } from "vitest";

import { errorPlace } from "./error-place";

it("names the place in the code", () => {
  expect(errorPlace(new Error("No such row"))[0]).toContain("error-place.test.ts");
});

it("leaves the message out, also when it looks like a place in the code", () => {
  const error = new Error("to ada@example.com\n    at ada@example.com:1:1");
  expect(errorPlace(error).join("\n")).not.toContain("ada@example.com");
});

it("answers nothing for a thrown value that is not an error", () => {
  expect(errorPlace("No such row")).toEqual([]);
});
