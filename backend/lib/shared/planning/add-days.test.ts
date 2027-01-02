import { expect, it } from "vitest";

import { addDays } from "./add-days";

it("moves over the end of a month and back", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
});
