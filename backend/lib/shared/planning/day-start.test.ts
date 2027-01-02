import { expect, it } from "vitest";

import { dayStart } from "./day-start";

it("refuses what is not a day", () => {
  expect(() => dayStart("tomorrow")).toThrow(TypeError);
});
